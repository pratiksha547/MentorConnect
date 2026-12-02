require('dotenv').config();
const bcrypt=require('bcryptjs'); const {pool}=require('./db');
(async()=>{
 try{
  const demos=[
   ['System Administrator','admin@mentorconnect.local','Admin@123','admin'],
   ['Aarav Mentor','mentor@mentorconnect.local','Mentor@123','mentor'],
   ['Ananya Student','student@mentorconnect.local','Student@123','student']
  ], ids={};
  for(const [name,email,password,role] of demos){
   const hash=await bcrypt.hash(password,12);
   const r=await pool.query(`INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4)
    ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name RETURNING user_id`,[name,email,hash,role]);
   ids[role]=r.rows[0].user_id;
  }
  await pool.query(`INSERT INTO mentor_profiles(user_id,department,expertise,experience,bio)
   VALUES($1,'Computer Science','Web Development, JavaScript, Projects','3 years','Senior student mentor.')
   ON CONFLICT(user_id) DO NOTHING`,[ids.mentor]);
  await pool.query(`INSERT INTO student_profiles(user_id,department,semester,interests)
   VALUES($1,'Computer Science','3rd Semester','Projects, hackathons')
   ON CONFLICT(user_id) DO NOTHING`,[ids.student]);
  await pool.query(`INSERT INTO opportunities(created_by,title,type,description,eligibility,deadline)
   SELECT $1,'Campus Innovation Hackathon','Hackathon','Build and present a solution to a real-world problem.','Undergraduate students',CURRENT_DATE+30
   WHERE NOT EXISTS(SELECT 1 FROM opportunities WHERE title='Campus Innovation Hackathon')`,[ids.admin]);
  console.log('Demo accounts created. Admin@123, Mentor@123, Student@123');
 }catch(e){console.error(e);process.exitCode=1;}finally{await pool.end();}
})();
