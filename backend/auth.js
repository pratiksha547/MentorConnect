const jwt=require('jsonwebtoken');
function auth(req,res,next){
 const h=req.headers.authorization||'', token=h.startsWith('Bearer ')?h.slice(7):null;
 if(!token)return res.status(401).json({error:'Please log in first.'});
 try{req.user=jwt.verify(token,process.env.JWT_SECRET);next();}
 catch{return res.status(401).json({error:'Session expired. Please log in again.'});}
}
function allow(...roles){return(req,res,next)=>req.user&&roles.includes(req.user.role)?next():res.status(403).json({error:'Access denied.'});}
module.exports={auth,allow};
