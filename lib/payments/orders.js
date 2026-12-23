import { findJobByBookingId, updateJob } from "../pipeline/store.js";

const GLOBAL_KEY = "__visio_payment_orders";

function memory() {
  if (!globalThis[GLOBAL_KEY]) globalThis[GLOBAL_KEY] = new Map();
  return globalThis[GLOBAL_KEY];
}

export async function saveOrder(order) {
  memory().set(order.id, order);
  try {
    const job = await findJobByBookingId(order.id);
    if (job) {
      await updateJob(job.id, (current) => ({ ...current, payment: order }));
    }
  } catch (error) {
    console.error("saveOrder job:", error.message);
  }
  return order;
}

export async function getOrder(id) {
  if (!id) return null;
  if (memory().has(id)) return memory().get(id);
  try {
    const job = await findJobByBookingId(id);
    if (job?.payment) {
      memory().set(id, job.payment);
      return job.payment;
    }
  } catch (error) {
    console.error("getOrder job:", error.message);
  }
  return null;
}

export function resetOrdersForTests() {
  memory().clear();
}
