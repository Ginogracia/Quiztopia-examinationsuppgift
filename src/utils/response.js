module.exports.ok = (body) => ({
  statusCode: 200,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
module.exports.created = (body) => ({
  statusCode: 201,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
module.exports.err = (statusCode, message) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ error: message }),
});