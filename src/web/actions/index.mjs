import users from "./users.mjs";
import plans from "./plans.mjs";
import stock from "./stock.mjs";
import doses from "./doses.mjs";
import drugs from "./drugs.mjs";

// POST /api/... → обработчик изменения данных.
export const actions = { ...users, ...plans, ...stock, ...doses, ...drugs };
