// Validate menu input. Returns the cleaned values on success, or { error } on failure
export function validateService(body) {
  const category = String(body.category || "").trim().slice(0, 40);
  const name = String(body.name || "").trim().slice(0, 80);
  const price = Number(body.price);
  const duration = body.duration === null || body.duration === "" || body.duration === undefined ? null : Number(body.duration);

  if (!category) return { error: "Please enter a category." };
  if (!name) return { error: "Please enter a service name." };
  if (!Number.isInteger(price) || price < 0 || price > 10000) return { error: "Price must be a whole number of dollars." };
  if (duration !== null && (!Number.isInteger(duration) || duration < 5 || duration > 720)) {
    return { error: "Duration must be 5–720 minutes, or left empty (call to book)." };
  }
  return { category, name, price, duration, pending: body.pending ? 1 : 0, active: body.active === false || body.active === 0 ? 0 : 1 };
}
