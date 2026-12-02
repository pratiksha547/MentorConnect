CREATE TABLE users(
 user_id SERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL, email VARCHAR(160) UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, role VARCHAR(20) NOT NULL CHECK(role IN('student','mentor','admin')),
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, is_active BOOLEAN DEFAULT TRUE
);
CREATE TABLE student_profiles(
 student_id SERIAL PRIMARY KEY, user_id INT UNIQUE NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 department VARCHAR(100) DEFAULT '', semester VARCHAR(30) DEFAULT '', academic_details TEXT DEFAULT '',
 interests TEXT DEFAULT '', profile_details TEXT DEFAULT ''
);
CREATE TABLE mentor_profiles(
 mentor_id SERIAL PRIMARY KEY, user_id INT UNIQUE NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 department VARCHAR(100) DEFAULT '', expertise TEXT DEFAULT '', experience VARCHAR(100) DEFAULT '', bio TEXT DEFAULT ''
);
CREATE TABLE questions(
 question_id SERIAL PRIMARY KEY, student_id INT NOT NULL REFERENCES student_profiles(student_id) ON DELETE CASCADE,
 title VARCHAR(200) NOT NULL, category VARCHAR(60) NOT NULL, description TEXT NOT NULL,
 is_anonymous BOOLEAN DEFAULT TRUE, status VARCHAR(20) DEFAULT 'open' CHECK(status IN('open','answered','hidden')),
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE answers(
 answer_id SERIAL PRIMARY KEY, question_id INT NOT NULL REFERENCES questions(question_id) ON DELETE CASCADE,
 mentor_id INT NOT NULL REFERENCES mentor_profiles(mentor_id) ON DELETE CASCADE,
 answer_text TEXT NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE(question_id,mentor_id)
);
CREATE TABLE opportunities(
 opportunity_id SERIAL PRIMARY KEY, created_by INT REFERENCES users(user_id) ON DELETE SET NULL,
 title VARCHAR(200) NOT NULL, type VARCHAR(60) NOT NULL, description TEXT NOT NULL,
 eligibility TEXT DEFAULT '', deadline DATE, application_link TEXT DEFAULT '',
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, is_active BOOLEAN DEFAULT TRUE
);
CREATE TABLE applications(
 application_id SERIAL PRIMARY KEY, student_id INT NOT NULL REFERENCES student_profiles(student_id) ON DELETE CASCADE,
 opportunity_id INT NOT NULL REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
 application_note TEXT DEFAULT '', submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 status VARCHAR(30) DEFAULT 'Submitted' CHECK(status IN('Submitted','Under Review','Shortlisted','Selected','Rejected')),
 UNIQUE(student_id,opportunity_id)
);
CREATE TABLE notifications(
 notification_id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 message TEXT NOT NULL, is_read BOOLEAN DEFAULT FALSE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE activity_logs(
 activity_id SERIAL PRIMARY KEY, user_id INT REFERENCES users(user_id) ON DELETE SET NULL,
 action VARCHAR(200) NOT NULL, details TEXT DEFAULT '', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_questions_status ON questions(status);
CREATE INDEX idx_opportunities_deadline ON opportunities(deadline);
CREATE INDEX idx_applications_student ON applications(student_id);
