// Per authenticated account, per API process. Never gate provider callbacks.
export function limitPerMinute(max) {
  const counts = new Map();
  let end = 0;
  return (req,res,next) => {
    const now = Date.now();
    if (now >= end) {
      counts.clear();
      end = now + 60000;
    }
    const id = req.user.id;
    const count = counts.get(id) || 0;
    if (count >= max || (!count && counts.size >= 50000)) {
      return res.set('Retry-After', String(Math.ceil((end-now)/1000))).sendStatus(429);
    }
    counts.set(id,count+1);
    return next();
  };
}
