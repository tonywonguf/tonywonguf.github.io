// The D1 databases and the model of the guest book over the HTTP address of Cloudflare.
// The account and the token come from the environment. No message of this file has them.

/** Gives `run(model, input)` and `database(name)`, with the same forms as the bindings of the worker. */
export function openAccount({ CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_API: base = "https://api.cloudflare.com/client/v4" }) {
  if (!account || !token) throw new Error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN");
  // An error of Cloudflare can repeat the path, and the path has the account.
  const cover = (text) => text.replaceAll(token, "***").replaceAll(account, "***");

  async function call(path, body) {
    let response;
    try {
      const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
      response = await fetch(`${base}/accounts/${account}/${path}`, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) });
    } catch (error) {
      // The message of `fetch` can have the token or the address.
      throw new Error(`Cloudflare gives no answer (${error.cause?.code ?? error.name})`);
    }
    const data = await response.json().catch(() => null);
    if (response.ok && data?.success) return data.result;
    const reasons = (data?.errors ?? []).map(({ code, message }) => `${code} ${message}`);
    throw new Error(cover([`Cloudflare gives the status ${response.status}`, ...reasons].join(": ")));
  }

  async function database(name) {
    const found = (await call(`d1/database?name=${name}`)).find((one) => one.name === name);
    if (!found) throw new Error(`The account has no database ${name}`);
    const path = `d1/database/${found.uuid}/query`;
    const statement = (sql, params = []) => {
      const all = async () => (await call(path, { sql, params }))[0];
      // Texts, because this address takes no other type. The columns make numbers of them again.
      return { sql, params, bind: (...values) => statement(sql, values.map(String)), all, run: all, first: async () => (await all()).results[0] ?? null };
    };
    return { prepare: (sql) => statement(sql), batch: (list) => call(path, { batch: list.map(({ sql, params }) => ({ sql, params })) }) };
  }

  return { run: (model, input) => call(`ai/run/${model}`, input), database };
}
