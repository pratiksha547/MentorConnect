
const $ = id => document.getElementById(id);

let token = localStorage.getItem('mc_token') || '';
let me = null;
let tab = 'overview';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[c]));

async function api(path, opt = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...(opt.headers || {})
    };

    if (token) {
        headers.Authorization = 'Bearer ' + token;
    }

    const response = await fetch('/api' + path, {
        ...opt,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || 'Request failed');
    }

    return data;
}

function msg(message) {
    const toast = $('toast');

    if (!toast) {
        alert(message);
        return;
    }

    toast.textContent = message;
    toast.style.display = 'block';

    setTimeout(() => {
        toast.style.display = 'none';
    }, 3000);
}

// HOME PAGE
function home() {
    $('home').classList.remove('d-none');
    $('auth').classList.add('d-none');
    $('dashboard').classList.add('d-none');

    nav();
}

function nav() {
    $('navActions').innerHTML = me
        ? `<span class="text-white me-3">${esc(me.name)}</span>
           <button class="btn btn-sm btn-light" onclick="dashboard()">Dashboard</button>
           <button class="btn btn-sm btn-outline-light" onclick="logout()">Log out</button>`
        : `<button class="btn btn-sm btn-outline-light" onclick="authPage('login')">Login</button>
           <button class="btn btn-sm btn-light" onclick="authPage('register')">Sign up</button>`;
}

// LOGIN AND REGISTRATION
function authPage(mode) {
    $('home').classList.add('d-none');
    $('dashboard').classList.add('d-none');
    $('auth').classList.remove('d-none');

    $('auth').innerHTML = `
        <div class="panel mx-auto mt-4" style="max-width:500px">
            <h2>${mode === 'login' ? 'Welcome back' : 'Create account'}</h2>

            <form id="authForm">
                ${mode === 'register'
                    ? `<label class="form-label">Name</label>
                       <input class="form-control mb-3" name="name" required>`
                    : ''}

                <label class="form-label">Email</label>
                <input class="form-control mb-3" name="email" type="email" required>

                <label class="form-label">Password</label>
                <input class="form-control mb-3" name="password" type="password" minlength="8" required>

                ${mode === 'register'
                    ? `<label class="form-label">Role</label>
                       <select class="form-select mb-3" name="role">
                           <option value="student">Student</option>
                           <option value="mentor">Mentor</option>
                       </select>`
                    : ''}

                <button class="btn btn-primary w-100">
                    ${mode === 'login' ? 'Login' : 'Register'}
                </button>
            </form>

            <p class="mt-3">
                <a href="#" onclick="authPage('${mode === 'login' ? 'register' : 'login'}');return false;">
                    ${mode === 'login' ? 'Create an account' : 'Already registered? Login'}
                </a>
            </p>
        </div>
    `;

    const authForm = $('authForm');

    authForm.onsubmit = async e => {
        e.preventDefault();

        const form = e.currentTarget;

        try {
            const details = Object.fromEntries(new FormData(form));

            const result = await api('/auth/' + mode, {
                method: 'POST',
                body: JSON.stringify(details)
            });

            token = result.token;
            localStorage.setItem('mc_token', token);

            me = result.user;

            nav();
            await dashboard();

        } catch (error) {
            msg(error.message);
        }
    };
}

function logout() {
    token = '';
    me = null;

    localStorage.removeItem('mc_token');

    home();
}

// DASHBOARD
async function dashboard() {
    try {
        me = await api('/me');

        nav();

        $('home').classList.add('d-none');
        $('auth').classList.add('d-none');
        $('dashboard').classList.remove('d-none');

        tab = 'overview';

        await render();

    } catch (error) {
        logout();
        msg('Your session expired. Please log in again.');
    }
}

// NAVIGATION TABS
function tabs() {
    const common = [
        ['overview', 'Overview'],
        ['clubs', 'Clubs']
    ];

    if (me.role === 'student') {
        return [
            ...common,
            ['mentors', 'Find mentors'],
            ['questions', 'Q&A forum'],
            ['opportunities', 'Opportunities'],
            ['applications', 'Applications'],
            ['profile', 'Profile'],
            ['notifications', 'Notifications']
        ];
    }

    if (me.role === 'mentor') {
        return [
            ...common,
            ['questions', 'Questions'],
            ['opportunities', 'Opportunities'],
            ['profile', 'Profile'],
            ['notifications', 'Notifications']
        ];
    }

    return [
        ...common,
        ['users', 'Users'],
        ['questions', 'Moderate Q&A'],
        ['opportunities', 'Opportunities'],
        ['applications', 'Applications'],
        ['activity', 'Activity']
    ];
}

// PAGE RENDERING
async function render() {
    $('dashboard').innerHTML = `
        <h2 class="fw-bold">Hello, ${esc(me.name)} 👋</h2>
        <p class="muted">${me.role.toUpperCase()} workspace</p>

        <div class="navtabs">
            ${tabs().map(([key, label]) => `
                <button
                    class="${tab === key ? 'active' : ''}"
                    onclick="tab='${key}';render()">
                    ${label}
                </button>
            `).join('')}
        </div>

        <div id="content">Loading...</div>
    `;

    try {
        let html = '';

        switch (tab) {
            case 'overview':
                html = await overview();
                break;

            case 'clubs':
                html = await clubs();
                break;

            case 'mentors':
                html = await mentors();
                break;

            case 'questions':
                html = await questions();
                break;

            case 'opportunities':
                html = await opportunities();
                break;

            case 'applications':
                html = await applications();
                break;

            case 'profile':
                html = await profile();
                break;

            case 'notifications':
                html = await notifications();
                break;

            case 'users':
                html = await users();
                break;

            case 'activity':
                html = await activity();
                break;
        }

        $('content').innerHTML = html;

        bind();

    } catch (error) {
        $('content').innerHTML = `
            <div class="alert alert-danger">
                ${esc(error.message)}
            </div>
        `;
    }
}

// OVERVIEW
async function overview() {
    if (me.role === 'admin') {
        const stats = await api('/admin/stats');

        return `
            <div class="row g-3">
                ${Object.entries(stats).map(([key, value]) => `
                    <div class="col-6 col-lg">
                        <div class="stat">
                            ${esc(key)}
                            <strong>${value}</strong>
                        </div>
                    </div>
                `).join('')}
            </div>

            <div class="panel mt-3">
                Manage users, questions, opportunities, applications and activity using the tabs.
            </div>
        `;
    }

    const [questionsList, opportunitiesList, notes] = await Promise.all([
        api('/questions'),
        api('/opportunities'),
        api('/notifications')
    ]);

    return `
        <div class="row g-3">
            <div class="col-md-4">
                <div class="stat">
                    Questions
                    <strong>${questionsList.length}</strong>
                </div>
            </div>

            <div class="col-md-4">
                <div class="stat">
                    Opportunities
                    <strong>${opportunitiesList.length}</strong>
                </div>
            </div>

            <div class="col-md-4">
                <div class="stat">
                    Unread notifications
                    <strong>${notes.filter(n => !n.is_read).length}</strong>
                </div>
            </div>
        </div>

        <div class="panel mt-3">
            Use the tabs to connect with mentors, ask questions and explore opportunities.
        </div>
    `;
}

// CLUBS
async function clubs() {
    const list = await api('/clubs');

    if (!list.length) {
        return `
            <div class="panel">
                <h5>Clubs</h5>
                <p>No active clubs are available yet.</p>
            </div>
        `;
    }

    return `
        <div class="mb-3">
            <h4 class="fw-bold">University Clubs</h4>
            <p class="muted">
                Explore student communities at KLE Technological University.
            </p>
        </div>

        <div class="row g-3">
            ${list.map(c => `
                <div class="col-12 col-lg-8">
                    <div class="panel h-100">

                        <span class="tag">
                            ${esc(c.category || 'Student Community')}
                        </span>

                        <h3 class="mt-3">${esc(c.club_name)}</h3>

                        <p class="muted">${esc(c.university)}</p>

                        <p>${esc(c.description)}</p>

                        <h6>Activities</h6>
                        <p>${esc(c.activities)}</p>

                        <div class="d-flex flex-wrap gap-2 mt-3">

                            ${c.instagram_url ? `
                                <a class="btn btn-outline-primary btn-sm"
                                   href="${esc(c.instagram_url)}"
                                   target="_blank"
                                   rel="noopener noreferrer">
                                    Instagram ↗
                                </a>
                            ` : ''}

                            ${c.linkedin_url ? `
                                <a class="btn btn-outline-primary btn-sm"
                                   href="${esc(c.linkedin_url)}"
                                   target="_blank"
                                   rel="noopener noreferrer">
                                    LinkedIn ↗
                                </a>
                            ` : ''}

                        </div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

// PROFILE
async function profile() {
    const p = await api('/profile');

    const fields = me.role === 'student'
        ? ['department', 'semester', 'academic_details', 'interests', 'profile_details']
        : ['department', 'expertise', 'experience', 'bio'];

    return `
        <div class="panel">
            <h5>My profile</h5>

            <form id="profileForm" class="row g-3">

                ${fields.map(key => `
                    <div class="col-md-6">
                        <label class="form-label">
                            ${key.replaceAll('_', ' ')}
                        </label>

                        <textarea class="form-control" name="${key}">${esc(p[key] || '')}</textarea>
                    </div>
                `).join('')}

                <div class="col-12">
                    <button class="btn btn-primary">Save profile</button>
                </div>

            </form>
        </div>
    `;
}

// FIND MENTORS
async function mentors() {
    const list = await api('/mentors');

    return `
        <div class="panel">
            <input
                class="form-control"
                id="mentorSearch"
                placeholder="Search mentors by name, department or skill">
        </div>

        <div class="row g-3" id="mentorList">

            ${list.map(m => `
                <div class="col-md-4">
                    <div class="item">
                        <span class="tag">${esc(m.department)}</span>

                        <h5 class="mt-2">${esc(m.name)}</h5>

                        <p>${esc(m.expertise)}</p>

                        <small class="muted">
                            ${esc(m.experience)} · ${esc(m.bio)}
                        </small>
                    </div>
                </div>
            `).join('') || '<p>No mentors available.</p>'}

        </div>
    `;
}

// Q&A FORUM
async function questions() {
    const list = await api('/questions');

    return `
        ${me.role === 'student' ? `
            <div class="panel">

                <h5>Ask a question anonymously</h5>

                <form id="questionForm">

                    <input
                        class="form-control mb-2"
                        name="title"
                        placeholder="Question title"
                        required
                        minlength="5"
                        maxlength="200">

                    <select class="form-select mb-2" name="category" required>
                        <option value="Academics">Academics</option>
                        <option value="Projects">Projects</option>
                        <option value="Coding" selected>Coding</option>
                        <option value="Career">Career</option>
                        <option value="Other">Other</option>
                    </select>

                    <textarea
                        class="form-control mb-2"
                        name="description"
                        placeholder="Describe your question"
                        required
                        minlength="10"></textarea>

                    <div class="form-check mb-2">
                        <input
                            class="form-check-input"
                            type="checkbox"
                            name="is_anonymous"
                            checked>

                        <label class="form-check-label">
                            Post anonymously
                        </label>
                    </div>

                    <button class="btn btn-primary" type="submit">
                        Post question
                    </button>

                </form>
            </div>
        ` : ''}

        <h5 class="mt-4 mb-3">Questions</h5>

        ${list.map(q => `
            <div class="item mb-3">

                <span class="tag">${esc(q.category)}</span>

                <span class="float-end muted">
                    ${esc(q.status)}
                </span>

                <h5 class="mt-2">${esc(q.title)}</h5>

                <p>${esc(q.description)}</p>

                <small class="muted">
                    ${esc(q.student_display)} · ${q.answer_count} answer(s)
                </small>

                <div class="mt-2">

                    <button
                        class="btn btn-sm btn-outline-primary"
                        onclick="answers(${q.question_id})">
                        View answers
                    </button>

                    ${me.role === 'mentor' ? `
                        <button
                            class="btn btn-sm btn-primary"
                            onclick="answer(${q.question_id})">
                            Answer
                        </button>
                    ` : ''}

                    ${me.role === 'admin' ? `
                        <button
                            class="btn btn-sm btn-outline-danger"
                            onclick="moderate(${q.question_id})">
                            Hide
                        </button>
                    ` : ''}

                </div>

                <div id="ans${q.question_id}" class="mt-2"></div>

            </div>
        `).join('') || '<p>No questions yet.</p>'}
    `;
}

// OPPORTUNITIES
async function opportunities() {
    const list = await api('/opportunities');

    return `
        ${['mentor', 'admin'].includes(me.role) ? `
            <div class="panel">

                <h5>Post an opportunity</h5>

                <form id="oppForm" class="row g-2">

                    <div class="col-md-6">
                        <input class="form-control" name="title"
                               placeholder="Title" required>
                    </div>

                    <div class="col-md-6">
                        <select class="form-select" name="type">
                            <option>Internship</option>
                            <option>Hackathon</option>
                            <option>Scholarship</option>
                            <option>Competition</option>
                            <option>Workshop</option>
                            <option>Other</option>
                        </select>
                    </div>

                    <div class="col-12">
                        <textarea class="form-control"
                                  name="description"
                                  placeholder="Description"
                                  required></textarea>
                    </div>

                    <div class="col-md-4">
                        <input class="form-control"
                               name="eligibility"
                               placeholder="Eligibility">
                    </div>

                    <div class="col-md-4">
                        <input class="form-control"
                               type="date"
                               name="deadline">
                    </div>

                    <div class="col-md-4">
                        <input class="form-control"
                               name="application_link"
                               placeholder="Application link">
                    </div>

                    <div class="col-12">
                        <button class="btn btn-primary">Publish</button>
                    </div>

                </form>
            </div>
        ` : ''}

        <div class="row g-3">

            ${list.map(o => `
                <div class="col-md-6">
                    <div class="item">

                        <span class="tag">${esc(o.type)}</span>

                        <h5 class="mt-2">${esc(o.title)}</h5>

                        <p>${esc(o.description)}</p>

                        <small class="muted">
                            Eligibility: ${esc(o.eligibility)}
                            · Deadline: ${esc(o.deadline || 'Not specified')}
                        </small>

                        <div class="mt-2">

                            ${o.application_link ? `
                                <a href="${esc(o.application_link)}"
                                   target="_blank"
                                   rel="noopener">
                                    Details ↗
                                </a>
                            ` : ''}

                            ${me.role === 'student' ? `
                                <button
                                    class="btn btn-sm btn-primary"
                                    onclick="apply(${o.opportunity_id})">
                                    Apply
                                </button>
                            ` : ''}

                            ${me.role === 'admin' ? `
                                <button
                                    class="btn btn-sm btn-outline-danger"
                                    onclick="removeOpp(${o.opportunity_id})">
                                    Remove
                                </button>
                            ` : ''}

                        </div>
                    </div>
                </div>
            `).join('') || '<p>No opportunities found.</p>'}

        </div>
    `;
}

// APPLICATIONS
async function applications() {
    const list = await api('/applications');

    return `
        <div class="panel">

            <h5>Applications</h5>

            <div class="table-responsive">

                <table class="table">

                    <thead>
                        <tr>
                            <th>Opportunity</th>
                            <th>Type</th>
                            <th>Status</th>
                            ${me.role === 'admin'
                                ? '<th>Student</th><th>Update</th>'
                                : ''}
                        </tr>
                    </thead>

                    <tbody>

                        ${list.map(a => `
                            <tr>
                                <td>${esc(a.title)}</td>
                                <td>${esc(a.type)}</td>
                                <td>${esc(a.status)}</td>

                                ${me.role === 'admin' ? `
                                    <td>${esc(a.student_name)}</td>

                                    <td>
                                        <select
                                            onchange="setStatus(${a.application_id},this.value)"
                                            class="form-select form-select-sm">

                                            ${['Submitted', 'Under Review', 'Shortlisted', 'Selected', 'Rejected']
                                                .map(s => `
                                                    <option ${s === a.status ? 'selected' : ''}>
                                                        ${s}
                                                    </option>
                                                `).join('')}

                                        </select>
                                    </td>
                                ` : ''}
                            </tr>
                        `).join('') || '<tr><td colspan="5">No applications yet.</td></tr>'}

                    </tbody>
                </table>
            </div>
        </div>
    `;
}

// NOTIFICATIONS
async function notifications() {
    const list = await api('/notifications');

    return `
        <div class="panel">

            <h5>Notifications</h5>

            ${list.map(n => `
                <div class="border-bottom py-3">

                    ${esc(n.message)}

                    <small class="muted">
                        ${new Date(n.created_at).toLocaleString()}
                    </small>

                    ${!n.is_read ? `
                        <button
                            class="btn btn-sm btn-outline-primary"
                            onclick="readNote(${n.notification_id})">
                            Mark read
                        </button>
                    ` : ''}

                </div>
            `).join('') || 'No notifications.'}

        </div>
    `;
}

// ADMIN USERS
async function users() {
    const list = await api('/admin/users');

    return `
        <div class="panel">

            <h5>User administration</h5>

            <div class="table-responsive">

                <table class="table">

                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Role</th>
                            <th>Active</th>
                            <th>Action</th>
                        </tr>
                    </thead>

                    <tbody>

                        ${list.map(u => `
                            <tr>
                                <td>${esc(u.name)}</td>
                                <td>${esc(u.email)}</td>
                                <td>${esc(u.role)}</td>
                                <td>${u.is_active}</td>

                                <td>
                                    <button
                                        class="btn btn-sm btn-outline-secondary"
                                        onclick="toggleUser(${u.id},${!u.is_active},'${u.role}')">
                                        ${u.is_active ? 'Deactivate' : 'Activate'}
                                    </button>
                                </td>
                            </tr>
                        `).join('')}

                    </tbody>
                </table>
            </div>
        </div>
    `;
}

// ACTIVITY LOG
async function activity() {
    const list = await api('/admin/activity');

    return `
        <div class="panel">

            <h5>Activity log</h5>

            ${list.map(a => `
                <div class="border-bottom py-2">

                    <b>${esc(a.action)}</b>
                    · ${esc(a.name || 'System')}

                    <small class="muted">
                        ${new Date(a.created_at).toLocaleString()}
                    </small>

                </div>
            `).join('') || 'No activity.'}

        </div>
    `;
}

// FORM HANDLERS
function bind() {

    // PROFILE FORM
    const profileForm = $('profileForm');

    if (profileForm) {
        profileForm.onsubmit = async e => {
            e.preventDefault();

            const form = e.currentTarget;

            try {
                await api('/profile', {
                    method: 'PUT',
                    body: JSON.stringify(
                        Object.fromEntries(new FormData(form))
                    )
                });

                msg('Profile saved successfully');

            } catch (error) {
                msg(error.message);
            }
        };
    }

    // QUESTION FORM
    const questionForm = $('questionForm');

    if (questionForm) {
        questionForm.onsubmit = async e => {
            e.preventDefault();

            const form = e.currentTarget;

            const details = Object.fromEntries(
                new FormData(form)
            );

            details.is_anonymous =
                form.elements.namedItem('is_anonymous').checked;

            try {
                await api('/questions', {
                    method: 'POST',
                    body: JSON.stringify(details)
                });

                msg('Question posted successfully!');

                await render();

            } catch (error) {
                msg(error.message);
            }
        };
    }

    // OPPORTUNITY FORM
    const oppForm = $('oppForm');

    if (oppForm) {
        oppForm.onsubmit = async e => {
            e.preventDefault();

            const form = e.currentTarget;

            try {
                await api('/opportunities', {
                    method: 'POST',
                    body: JSON.stringify(
                        Object.fromEntries(new FormData(form))
                    )
                });

                msg('Opportunity published successfully');

                await render();

            } catch (error) {
                msg(error.message);
            }
        };
    }

    // MENTOR SEARCH
    const mentorSearch = $('mentorSearch');

    if (mentorSearch) {
        mentorSearch.oninput = async () => {
            try {
                const list = await api(
                    '/mentors?q=' + encodeURIComponent(mentorSearch.value)
                );

                $('mentorList').innerHTML = list.map(m => `
                    <div class="col-md-4">
                        <div class="item">
                            <h5>${esc(m.name)}</h5>
                            <p>${esc(m.expertise)}</p>
                        </div>
                    </div>
                `).join('') || 'No matches';

            } catch (error) {
                msg(error.message);
            }
        };
    }
}

// Q&A: VIEW ANSWERS
async function answers(id) {
    try {
        const list = await api(`/questions/${id}/answers`);

        const container = $('ans' + id);

        if (!container) return;

        container.innerHTML = list.map(a => `
            <div class="bg-light rounded p-2 mb-2">
                <b>${esc(a.mentor_name)}</b>
                <p>${esc(a.answer_text)}</p>
            </div>
        `).join('') || 'No answers yet.';

    } catch (error) {
        msg(error.message);
    }
}

// Q&A: MENTOR ANSWER
async function answer(id) {
    const answerText = prompt('Enter your answer (at least 10 characters):');

    if (!answerText || !answerText.trim()) {
        return;
    }

    try {
        await api(`/questions/${id}/answers`, {
            method: 'POST',
            body: JSON.stringify({
                answer_text: answerText.trim()
            })
        });

        msg('Answer submitted successfully');

        await render();

    } catch (error) {
        msg(error.message);
    }
}

// Q&A: ADMIN MODERATION
async function moderate(id) {
    try {
        await api(`/admin/questions/${id}/moderate`, {
            method: 'PUT',
            body: JSON.stringify({
                status: 'hidden'
            })
        });

        msg('Question hidden');

        await render();

    } catch (error) {
        msg(error.message);
    }
}

// APPLY FOR OPPORTUNITY
async function apply(id) {
    const applicationNote = prompt('Optional application note') || '';

    try {
        await api(`/opportunities/${id}/apply`, {
            method: 'POST',
            body: JSON.stringify({
                application_note: applicationNote
            })
        });

        msg('Application submitted successfully');

    } catch (error) {
        msg(error.message);
    }
}

// REMOVE OPPORTUNITY
async function removeOpp(id) {
    if (!confirm('Remove this opportunity?')) {
        return;
    }

    try {
        await api(`/opportunities/${id}`, {
            method: 'DELETE'
        });

        msg('Opportunity removed');

        await render();

    } catch (error) {
        msg(error.message);
    }
}

// UPDATE APPLICATION STATUS
async function setStatus(id, status) {
    try {
        await api(`/applications/${id}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status })
        });

        msg('Status updated');

    } catch (error) {
        msg(error.message);
    }
}

// MARK NOTIFICATION AS READ
async function readNote(id) {
    try {
        await api(`/notifications/${id}/read`, {
            method: 'PUT'
        });

        await render();

    } catch (error) {
        msg(error.message);
    }
}

// ADMIN: ACTIVATE / DEACTIVATE USER
async function toggleUser(id, isActive, role) {
    try {
        await api(`/admin/users/${id}`, {
            method: 'PUT',
            body: JSON.stringify({
                is_active: isActive,
                role
            })
        });

        msg('User updated');

        await render();

    } catch (error) {
        msg(error.message);
    }
}

// INITIAL APPLICATION LOAD
(async function init() {
    nav();

    if (token) {
        try {
            me = await api('/me');
            await dashboard();

        } catch (error) {
            logout();
        }
    }
})();
