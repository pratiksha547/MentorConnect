
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');

const { pool } = require('./db');
const { auth, allow } = require('./auth');

if (!process.env.JWT_SECRET) {
    console.error('Set JWT_SECRET in .env');
    process.exit(1);
}

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static('../frontend'));

const check = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).json({
            error: errors.array()[0].msg
        });
    }

    next();
};

const log = async (uid, action, details = '') =>
    pool.query(
        'INSERT INTO activity_logs(user_id, action, details) VALUES($1, $2, $3)',
        [uid, action, details]
    ).catch(() => {});

const notify = async (uid, msg) =>
    pool.query(
        'INSERT INTO notifications(user_id, message) VALUES($1, $2)',
        [uid, msg]
    );

const pid = async (table, col, uid) => {
    const result = await pool.query(
        `SELECT ${col} FROM ${table} WHERE user_id = $1`,
        [uid]
    );

    return result.rows[0]?.[col];
};

// Code Club team information supplied by the user.
const codeClubTeam = [
    {
        name: 'Hrishikesh Patil',
        role: 'President',
        linkedin_url: 'https://www.linkedin.com/in/hrishikesh-patil-503435291/'
    },
    {
        name: 'Tanvi Naik',
        role: 'Vice President',
        linkedin_url: 'https://www.linkedin.com/in/tanvinaik736/'
    },
    {
        name: 'Vishruth Hegde',
        role: 'Mentor at Code Club',
        linkedin_url: 'https://www.linkedin.com/in/hegdev13/'
    },
    {
        name: 'Anirudh Hanchinamani',
        role: 'Co-founder and Mentor',
        linkedin_url: 'https://www.linkedin.com/in/a9irudh/'
    },
    {
        name: 'Akshat Purohit',
        role: 'Member',
        linkedin_url: 'https://www.linkedin.com/in/akshat-purohit-175635336/'
    }
];

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
});

// GET all active clubs, including Code Club team information
app.get('/api/clubs', auth, async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                club_id,
                club_name,
                slug,
                category,
                university,
                description,
                activities,
                instagram_url,
                linkedin_url
            FROM clubs
            WHERE is_active = TRUE
            ORDER BY club_name;
        `);

        const clubs = result.rows.map(club => ({
            ...club,

            // Use the saved database links, with Code Club fallbacks.
            instagram_url: club.slug === 'kle-tech-code-club'
                ? (club.instagram_url || 'https://www.instagram.com/kletechcodeclub/')
                : club.instagram_url,

            linkedin_url: club.slug === 'kle-tech-code-club'
                ? (club.linkedin_url || 'https://www.linkedin.com/company/code-club-kletu/')
                : club.linkedin_url,

            // Include the five supplied Code Club team members.
            team_members: club.slug === 'kle-tech-code-club'
                ? codeClubTeam
                : []
        }));

        res.json(clubs);

    } catch (error) {
        console.error('Clubs API error:', error);

        res.status(500).json({
            error: 'Could not load clubs.'
        });
    }
});

// REGISTER
app.post('/api/auth/register', [
    body('name').trim().isLength({ min: 2, max: 120 }),
    body('email').isEmail(),
    body('password').isLength({ min: 8 }),
    body('role').isIn(['student', 'mentor'])
], check, async (req, res) => {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const b = req.body;
        const hash = await bcrypt.hash(b.password, 12);

        const result = await client.query(
            `INSERT INTO users(name, email, password_hash, role)
             VALUES($1, $2, $3, $4)
             RETURNING user_id, name, email, role`,
            [b.name, b.email.toLowerCase(), hash, b.role]
        );

        const user = result.rows[0];

        await client.query(
            `INSERT INTO ${b.role === 'student' ? 'student_profiles' : 'mentor_profiles'}(user_id)
             VALUES($1)`,
            [user.user_id]
        );

        await client.query('COMMIT');

        const token = jwt.sign(
            { id: user.user_id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        await log(user.user_id, 'Registered');

        res.status(201).json({ token, user });

    } catch (error) {
        await client.query('ROLLBACK');

        res.status(error.code === '23505' ? 409 : 500).json({
            error: error.code === '23505'
                ? 'Email already registered.'
                : 'Registration failed.'
        });

    } finally {
        client.release();
    }
});

// LOGIN
app.post('/api/auth/login', [
    body('email').isEmail(),
    body('password').notEmpty()
], check, async (req, res) => {
    const result = await pool.query(
        'SELECT * FROM users WHERE email = $1 AND is_active = TRUE',
        [req.body.email.toLowerCase()]
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(req.body.password, user.password_hash))) {
        return res.status(401).json({
            error: 'Invalid email or password.'
        });
    }

    const token = jwt.sign(
        { id: user.user_id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: '8h' }
    );

    await log(user.user_id, 'Logged in');

    res.json({
        token,
        user: {
            id: user.user_id,
            name: user.name,
            email: user.email,
            role: user.role
        }
    });
});

// CURRENT USER
app.get('/api/me', auth, async (req, res) => {
    const result = await pool.query(
        `SELECT user_id AS id, name, email, role
         FROM users
         WHERE user_id = $1 AND is_active`,
        [req.user.id]
    );

    if (result.rows[0]) {
        res.json(result.rows[0]);
    } else {
        res.status(404).json({ error: 'User not found.' });
    }
});

// GET PROFILE
app.get('/api/profile', auth, async (req, res) => {
    const table = req.user.role === 'student'
        ? 'student_profiles'
        : req.user.role === 'mentor'
            ? 'mentor_profiles'
            : null;

    if (!table) {
        return res.json({});
    }

    const result = await pool.query(
        `SELECT u.name, u.email, p.*
         FROM users u
         JOIN ${table} p ON p.user_id = u.user_id
         WHERE u.user_id = $1`,
        [req.user.id]
    );

    res.json(result.rows[0] || {});
});

// UPDATE PROFILE
app.put('/api/profile', auth, async (req, res) => {
    const b = req.body;
    let sql;
    let values;

    if (req.user.role === 'student') {
        sql = `UPDATE student_profiles
               SET department = $1, semester = $2,
                   academic_details = $3, interests = $4,
                   profile_details = $5
               WHERE user_id = $6`;

        values = [
            b.department || '',
            b.semester || '',
            b.academic_details || '',
            b.interests || '',
            b.profile_details || '',
            req.user.id
        ];

    } else if (req.user.role === 'mentor') {
        sql = `UPDATE mentor_profiles
               SET department = $1, expertise = $2,
                   experience = $3, bio = $4
               WHERE user_id = $5`;

        values = [
            b.department || '',
            b.expertise || '',
            b.experience || '',
            b.bio || '',
            req.user.id
        ];

    } else {
        return res.status(403).json({ error: 'Not applicable.' });
    }

    await pool.query(sql, values);
    await log(req.user.id, 'Updated profile');

    res.json({ message: 'Profile saved.' });
});

// GET MENTORS
app.get('/api/mentors', auth, async (req, res) => {
    const search = '%' + (req.query.q || '') + '%';

    const result = await pool.query(
        `SELECT u.user_id AS id, u.name,
                p.department, p.expertise, p.experience, p.bio
         FROM users u
         JOIN mentor_profiles p USING(user_id)
         WHERE u.role = 'mentor'
           AND u.is_active
           AND (
               u.name ILIKE $1
               OR p.department ILIKE $1
               OR p.expertise ILIKE $1
           )
         ORDER BY u.name`,
        [search]
    );

    res.json(result.rows);
});

// GET QUESTIONS
app.get('/api/questions', auth, async (req, res) => {
    const own = req.user.role === 'student';

    const sql = `
        SELECT
            q.*,
            CASE
                WHEN q.is_anonymous THEN 'Anonymous Student'
                ELSE u.name
            END AS student_display,
            COUNT(a.answer_id)::int AS answer_count
        FROM questions q
        JOIN student_profiles p USING(student_id)
        JOIN users u USING(user_id)
        LEFT JOIN answers a USING(question_id)
        WHERE q.status <> 'hidden'
        ${own ? 'AND p.user_id = $1' : ''}
        GROUP BY q.question_id, u.name
        ORDER BY q.created_at DESC
    `;

    const result = await pool.query(sql, own ? [req.user.id] : []);

    res.json(result.rows);
});

// POST QUESTION
app.post('/api/questions', auth, allow('student'), [
    body('title').trim().isLength({ min: 5, max: 200 }),
    body('category').isIn(['Academics', 'Projects', 'Coding', 'Career', 'Other']),
    body('description').trim().isLength({ min: 10, max: 5000 })
], check, async (req, res) => {
    const studentId = await pid(
        'student_profiles',
        'student_id',
        req.user.id
    );

    const b = req.body;

    const result = await pool.query(
        `INSERT INTO questions
         (student_id, title, category, description, is_anonymous)
         VALUES($1, $2, $3, $4, $5)
         RETURNING *`,
        [
            studentId,
            b.title,
            b.category,
            b.description,
            b.is_anonymous !== false
        ]
    );

    await log(req.user.id, 'Posted question', b.title);

    res.status(201).json(result.rows[0]);
});

// GET ANSWERS FOR A QUESTION
app.get('/api/questions/:id/answers', auth, async (req, res) => {
    const result = await pool.query(
        `SELECT a.*, u.name AS mentor_name
         FROM answers a
         JOIN mentor_profiles p USING(mentor_id)
         JOIN users u USING(user_id)
         WHERE question_id = $1
         ORDER BY updated_at`,
        [req.params.id]
    );

    res.json(result.rows);
});

// POST ANSWER (MENTORS ONLY)
app.post('/api/questions/:id/answers', auth, allow('mentor'), [
    body('answer_text').trim().isLength({ min: 10, max: 5000 })
], check, async (req, res) => {
    const mentorId = await pid(
        'mentor_profiles',
        'mentor_id',
        req.user.id
    );

    const question = await pool.query(
        `SELECT p.user_id
         FROM questions q
         JOIN student_profiles p USING(student_id)
         WHERE question_id = $1 AND status <> $2`,
        [req.params.id, 'hidden']
    );

    if (!question.rows[0]) {
        return res.status(404).json({
            error: 'Question not found.'
        });
    }

    const result = await pool.query(
        `INSERT INTO answers(question_id, mentor_id, answer_text)
         VALUES($1, $2, $3)
         ON CONFLICT(question_id, mentor_id)
         DO UPDATE SET
             answer_text = EXCLUDED.answer_text,
             updated_at = NOW()
         RETURNING *`,
        [req.params.id, mentorId, req.body.answer_text]
    );

    await pool.query(
        "UPDATE questions SET status = 'answered' WHERE question_id = $1",
        [req.params.id]
    );

    await notify(
        question.rows[0].user_id,
        'A mentor answered your question.'
    );

    res.status(201).json(result.rows[0]);
});

// UPDATE ANSWER (MENTOR)
app.put('/api/answers/:id', auth, allow('mentor'), async (req, res) => {
    const mentorId = await pid(
        'mentor_profiles',
        'mentor_id',
        req.user.id
    );

    const result = await pool.query(
        `UPDATE answers
         SET answer_text = $1, updated_at = NOW()
         WHERE answer_id = $2 AND mentor_id = $3
         RETURNING *`,
        [req.body.answer_text, req.params.id, mentorId]
    );

    if (result.rows[0]) {
        res.json(result.rows[0]);
    } else {
        res.status(404).json({ error: 'Answer not found.' });
    }
});

// GET OPPORTUNITIES
app.get('/api/opportunities', auth, async (req, res) => {
    const search = '%' + (req.query.q || '') + '%';

    const result = await pool.query(
        `SELECT *
         FROM opportunities
         WHERE is_active
           AND (
               title ILIKE $1
               OR type ILIKE $1
               OR description ILIKE $1
           )
         ORDER BY deadline NULLS LAST, created_at DESC`,
        [search]
    );

    res.json(result.rows);
});

// CREATE OPPORTUNITY
app.post('/api/opportunities', auth, allow('mentor', 'admin'), [
    body('title').trim().isLength({ min: 3, max: 200 }),
    body('type').isIn([
        'Internship',
        'Hackathon',
        'Scholarship',
        'Competition',
        'Workshop',
        'Other'
    ]),
    body('description').trim().isLength({ min: 10 })
], check, async (req, res) => {
    const b = req.body;

    const result = await pool.query(
        `INSERT INTO opportunities
         (created_by, title, type, description, eligibility,
          deadline, application_link)
         VALUES($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
            req.user.id,
            b.title,
            b.type,
            b.description,
            b.eligibility || '',
            b.deadline || null,
            b.application_link || ''
        ]
    );

    await log(req.user.id, 'Created opportunity', b.title);

    res.status(201).json(result.rows[0]);
});

// UPDATE OPPORTUNITY
app.put('/api/opportunities/:id', auth, allow('admin'), async (req, res) => {
    const b = req.body;

    const result = await pool.query(
        `UPDATE opportunities
         SET title = $1, type = $2, description = $3,
             eligibility = $4, deadline = $5,
             application_link = $6, is_active = $7
         WHERE opportunity_id = $8
         RETURNING *`,
        [
            b.title,
            b.type,
            b.description,
            b.eligibility || '',
            b.deadline || null,
            b.application_link || '',
            b.is_active !== false,
            req.params.id
        ]
    );

    if (result.rows[0]) {
        res.json(result.rows[0]);
    } else {
        res.status(404).json({ error: 'Not found.' });
    }
});

// DELETE / HIDE OPPORTUNITY
app.delete('/api/opportunities/:id', auth, allow('admin'), async (req, res) => {
    await pool.query(
        'UPDATE opportunities SET is_active = FALSE WHERE opportunity_id = $1',
        [req.params.id]
    );

    res.json({ message: 'Opportunity hidden.' });
});

// APPLY FOR OPPORTUNITY
app.post('/api/opportunities/:id/apply', auth, allow('student'), async (req, res) => {
    const studentId = await pid(
        'student_profiles',
        'student_id',
        req.user.id
    );

    try {
        const result = await pool.query(
            `INSERT INTO applications
             (student_id, opportunity_id, application_note)
             VALUES($1, $2, $3)
             RETURNING *`,
            [
                studentId,
                req.params.id,
                req.body.application_note || ''
            ]
        );

        await log(req.user.id, 'Applied for opportunity');

        res.status(201).json(result.rows[0]);

    } catch (error) {
        res.status(error.code === '23505' ? 409 : 400).json({
            error: error.code === '23505'
                ? 'Already applied.'
                : 'Could not submit application.'
        });
    }
});

// GET APPLICATIONS
app.get('/api/applications', auth, async (req, res) => {
    let result;

    if (req.user.role === 'student') {
        result = await pool.query(
            `SELECT a.*, o.title, o.type
             FROM applications a
             JOIN student_profiles p USING(student_id)
             JOIN opportunities o USING(opportunity_id)
             WHERE p.user_id = $1
             ORDER BY submitted_at DESC`,
            [req.user.id]
        );

    } else if (req.user.role === 'admin') {
        result = await pool.query(
            `SELECT a.*, o.title, o.type, u.name AS student_name
             FROM applications a
             JOIN opportunities o USING(opportunity_id)
             JOIN student_profiles p USING(student_id)
             JOIN users u USING(user_id)
             ORDER BY submitted_at DESC`
        );

    } else {
        return res.status(403).json({
            error: 'Access denied.'
        });
    }

    res.json(result.rows);
});

// UPDATE APPLICATION STATUS
app.put('/api/applications/:id/status', auth, allow('admin'), async (req, res) => {
    const allowed = [
        'Submitted',
        'Under Review',
        'Shortlisted',
        'Selected',
        'Rejected'
    ];

    if (!allowed.includes(req.body.status)) {
        return res.status(400).json({
            error: 'Invalid status.'
        });
    }

    const result = await pool.query(
        `UPDATE applications
         SET status = $1
         WHERE application_id = $2
         RETURNING *`,
        [req.body.status, req.params.id]
    );

    if (!result.rows[0]) {
        return res.status(404).json({
            error: 'Application not found.'
        });
    }

    const user = await pool.query(
        `SELECT p.user_id
         FROM applications a
         JOIN student_profiles p USING(student_id)
         WHERE application_id = $1`,
        [req.params.id]
    );

    if (user.rows[0]) {
        await notify(
            user.rows[0].user_id,
            'Application status: ' + req.body.status
        );
    }

    res.json(result.rows[0]);
});

// GET NOTIFICATIONS
app.get('/api/notifications', auth, async (req, res) => {
    const result = await pool.query(
        `SELECT *
         FROM notifications
         WHERE user_id = $1
         ORDER BY created_at DESC`,
        [req.user.id]
    );

    res.json(result.rows);
});

// MARK NOTIFICATION AS READ
app.put('/api/notifications/:id/read', auth, async (req, res) => {
    await pool.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE notification_id = $1 AND user_id = $2`,
        [req.params.id, req.user.id]
    );

    res.json({ message: 'Read' });
});

// ADMIN: GET USERS
app.get('/api/admin/users', auth, allow('admin'), async (req, res) => {
    const result = await pool.query(
        `SELECT user_id AS id, name, email, role,
                is_active, created_at
         FROM users
         ORDER BY created_at DESC`
    );

    res.json(result.rows);
});

// ADMIN: UPDATE USER
app.put('/api/admin/users/:id', auth, allow('admin'), async (req, res) => {
    if (!['student', 'mentor', 'admin'].includes(req.body.role)) {
        return res.status(400).json({
            error: 'Invalid role.'
        });
    }

    const result = await pool.query(
        `UPDATE users
         SET role = $1, is_active = $2
         WHERE user_id = $3
         RETURNING user_id AS id, name, email, role, is_active`,
        [
            req.body.role,
            req.body.is_active !== false,
            req.params.id
        ]
    );

    if (result.rows[0]) {
        res.json(result.rows[0]);
    } else {
        res.status(404).json({ error: 'User not found.' });
    }
});

// ADMIN: MODERATE QUESTIONS
app.put('/api/admin/questions/:id/moderate', auth, allow('admin'), async (req, res) => {
    if (!['open', 'answered', 'hidden'].includes(req.body.status)) {
        return res.status(400).json({
            error: 'Invalid status.'
        });
    }

    const result = await pool.query(
        `UPDATE questions
         SET status = $1
         WHERE question_id = $2
         RETURNING *`,
        [req.body.status, req.params.id]
    );

    if (result.rows[0]) {
        res.json(result.rows[0]);
    } else {
        res.status(404).json({ error: 'Question not found.' });
    }
});

// ADMIN: ACTIVITY
app.get('/api/admin/activity', auth, allow('admin'), async (req, res) => {
    const result = await pool.query(
        `SELECT l.*, u.name
         FROM activity_logs l
         LEFT JOIN users u USING(user_id)
         ORDER BY created_at DESC
         LIMIT 150`
    );

    res.json(result.rows);
});

// ADMIN: DASHBOARD STATS
app.get('/api/admin/stats', auth, allow('admin'), async (req, res) => {
    const result = await pool.query(`
        SELECT
            (SELECT COUNT(*) FROM users
             WHERE role = 'student' AND is_active) AS students,

            (SELECT COUNT(*) FROM users
             WHERE role = 'mentor' AND is_active) AS mentors,

            (SELECT COUNT(*) FROM questions
             WHERE status <> 'hidden') AS questions,

            (SELECT COUNT(*) FROM opportunities
             WHERE is_active) AS opportunities,

            (SELECT COUNT(*) FROM applications) AS applications
    `);

    res.json(result.rows[0]);
});

// UNKNOWN API ROUTES
app.use('/api', (req, res) => {
    res.status(404).json({
        error: 'API route not found.'
    });
});

// ERROR HANDLER
app.use((err, req, res, next) => {
    console.error(err);

    res.status(500).json({
        error: 'Unexpected server error.'
    });
});

// START SERVER
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log('MentorConnect running at http://localhost:' + PORT);
});
