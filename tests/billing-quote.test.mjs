import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve: (specifier, context, next) =>
    specifier.startsWith("@/")
      ? next(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context)
      : next(specifier, context),
});
const { computeBillingQuote } = await import("../lib/billing/server.ts");

const DAY = 24 * 60 * 60 * 1000;
const at = (days) => new Date(Date.now() + days * DAY).toISOString();

/** Stands in for the database. `checkIns` are the times at which visitors were checked in. */
function database({ company, lastBill, reversals = [], checkIns = [] }) {
  return {
    from(table) {
      const range = {};
      let columns;
      const query = {
        select: (list) => ((columns = list), query),
        gte: (_, value) => ((range.from = value), query),
        lt: (_, value) => ((range.to = value), query),
        single: () => query,
        then(resolve) {
          if (table === "companies") return resolve({ data: company, error: null });
          if (table === "visitors") {
            const count = checkIns.filter((time) => time >= range.from && time < range.to).length;
            return resolve({ count, error: null });
          }
          const isReversals = columns.includes("reversal_debt");
          resolve({ data: isReversals ? reversals : lastBill ? [lastBill] : [], error: null });
        },
      };
      for (const name of ["eq", "is", "not", "or", "order", "limit"]) query[name] = () => query;
      return query;
    },
  };
}

const company = (values) => ({
  created_at: at(-100),
  updated_at: at(-1),
  plan_tier: "basic",
  subscription_status: "paid",
  subscription_ends_at: at(-5),
  usage_billable_from: null,
  ...values,
});
const visits = (count, days) => Array(count).fill(at(days));
const quoteFor = async (state) => (await computeBillingQuote(database(state), "company")).quote;

test("each checked-in visitor costs KES 3", async () => {
  const quote = await quoteFor({ company: company(), checkIns: visits(1000, -2) });
  assert.equal(quote.billableVisitors, 1000);
  assert.equal(quote.amount, 3000);
});

test("no plan set costs the same", async () => {
  const state = { company: company({ plan_tier: null }), checkIns: visits(4, -2) };
  assert.equal((await quoteFor(state)).amount, 12);
});

test("nothing is due without visitors, whatever has run out", async () => {
  assert.equal((await quoteFor({ company: company() })).amount, 0);
});

test("visitors before the last bill are not charged again", async () => {
  const checkIns = [...visits(50, -20), ...visits(7, -2)];
  const quote = await quoteFor({ company: company(), lastBill: { created_at: at(-10) }, checkIns });
  assert.equal(quote.amount, 21);
});

test("a running trial is free, and only later visitors are charged after it", async () => {
  const trial = { subscription_status: "trial" };
  const running = await quoteFor({
    company: company({ ...trial, subscription_ends_at: at(5) }),
    checkIns: visits(2000, -2),
  });
  assert.deepEqual([running.isTrial, running.amount], [true, 0]);

  for (const plan_tier of [null, "trial_1"]) {
    const ended = await quoteFor({
      company: company({ ...trial, plan_tier, subscription_ends_at: at(-5) }),
      checkIns: [...visits(30, -10), ...visits(10, -2)],
    });
    assert.deepEqual([ended.isTrial, ended.amount], [false, 30]);
  }
});

test("a reversed payment is owed on top", async () => {
  const state = { company: company(), checkIns: visits(1, -2) };
  const reversals = [{ id: "a", reversal_debt: 120 }];
  const { quote, settles } = await computeBillingQuote(database({ ...state, reversals }), "company");
  assert.equal(quote.amount, 123);
  assert.deepEqual(settles, ["a"]);
});

test("a company still on an old plan is not billed for past visitors", async (t) => {
  t.mock.method(console, "warn", () => {});
  for (const plan_tier of ["premium", "custom", "Premium"]) {
    const quote = await quoteFor({ company: company({ plan_tier }), checkIns: visits(5000, -50) });
    assert.equal(quote.amount, 0);
  }
});

test("a company moved by 0017 pays from its billable date only", async () => {
  const moved = { usage_billable_from: at(-3) };
  const checkIns = [...visits(900, -30), ...visits(2, -1)];
  assert.equal((await quoteFor({ company: company(moved), checkIns })).amount, 6);
  const prepaid = { usage_billable_from: at(20), subscription_ends_at: at(20) };
  assert.equal((await quoteFor({ company: company(prepaid), checkIns })).amount, 0);
});
