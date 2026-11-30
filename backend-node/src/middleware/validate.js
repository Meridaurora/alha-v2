/**
 * Small request-body validator.
 * FastAPI/Pydantic answered invalid bodies with 422; this keeps that behaviour.
 *
 * schema: { field: { type: 'int' | 'number' | 'string', required?: boolean } }
 */
function validateBody(schema) {
  return (req, res, next) => {
    const body = req.body || {};
    const clean = {};

    for (const [field, rule] of Object.entries(schema)) {
      const value = body[field];
      const missing = value === undefined || value === null || value === '';

      if (missing) {
        if (rule.required) return res.status(422).json({ detail: `Field '${field}' is required.` });
        clean[field] = rule.default ?? null;
        continue;
      }

      if (rule.type === 'string') {
        if (typeof value !== 'string') return res.status(422).json({ detail: `Field '${field}' must be text.` });
        clean[field] = value;
      } else {
        const num = Number(value);
        if (!Number.isFinite(num)) return res.status(422).json({ detail: `Field '${field}' must be a number.` });
        if (rule.type === 'int' && !Number.isInteger(num)) {
          return res.status(422).json({ detail: `Field '${field}' must be a whole number.` });
        }
        clean[field] = num;
      }
    }

    req.valid = clean;
    return next();
  };
}

module.exports = { validateBody };
