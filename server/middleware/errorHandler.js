export const notFound = (req, res, next) => {
  const e = new Error(`Route not found: ${req.originalUrl}`);
  e.statusCode = 404;
  next(e);
};
export const errorHandler = (err, req, res, next) => {
  let status = err.statusCode || 500;
  let message = err.message || "Server error";
  if (err.name === "ValidationError") { status = 400; message = Object.values(err.errors).map((e) => e.message).join(", "); }
  else if (err.name === "CastError") { status = 400; message = `Invalid ${err.path}`; }
  else if (err.code === 11000) { status = 409; message = `Duplicate value for ${Object.keys(err.keyPattern || {}).join(", ")}`; }
  else if (err.name === "MulterError") { status = 400; }
  if (status === 500) console.error(err);
  res.status(status).json({ success: false, message, ...(process.env.NODE_ENV === "development" && status === 500 && { stack: err.stack }) });
};
