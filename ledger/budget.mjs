// How many storage rows the ledger may read in one day (docs/adr/0053). Every Durable Object of the account shares 5 million, and over that
// none of them starts, whichever site it belongs to. So the ledger stops itself long before, and goes on at midnight UTC, when the count starts again.

/** Under a third of what the account may read. A normal day is about 500,000 (docs/adr/0019). */
export const ROWS_PER_DAY = 1_500_000;
/** Anyone may open the page and /health. Once this much is read they rest, so visitors can't use up what events need. */
export const ROWS_FOR_PAGE = 1_000_000;

const DAY = 24 * 3_600_000;
const dayOf = (now) => new Date(now).toISOString().slice(0, 10);

/** exec(query, ...values): a Durable Object's storage.sql.exec. Its cursor says how many rows the question read. */
export class RowBudget {
  #exec;
  #day = null;
  #read = 0;
  #saved = 0;
  constructor(exec) { this.#exec = exec; }

  /** Asks a question and counts what it read. The count is final only once every row was taken. */
  sql = (query, ...values) => {
    const cursor = this.#exec(query, ...values), rows = cursor.toArray();
    this.#read += cursor.rowsRead;
    return rows;
  };

  /** Called once the tables are there. An object that starts again goes on from what it had saved. */
  load(now) {
    const [day, read] = (this.sql("SELECT value FROM meta WHERE key = 'rows'")[0]?.value ?? "").split(" ");
    this.#day = dayOf(now);
    if (day === this.#day) this.#read += Number(read);
    this.#saved = this.#read;
  }
  /** Rows written are shared too, so a visitor's look is only saved once enough came together. */
  save(now, atLeast = 0) {
    this.#turn(now);
    if (this.#read - this.#saved < atLeast) return;
    this.#saved = this.#read;
    this.sql("INSERT INTO meta (key, value) VALUES ('rows', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", `${this.#day} ${this.#read}`);
  }

  /** Whether the ledger rests now. Reads nothing, so asking again and again costs nothing. */
  spent(now, limit = ROWS_PER_DAY) { this.#turn(now); return this.#read >= limit; }
  /** When it goes on: a minute after midnight UTC, because two clocks may differ. */
  back(now) { return (Math.floor(now / DAY) + 1) * DAY + 60_000; }

  #turn(now) { if (dayOf(now) !== this.#day) { this.#day = dayOf(now); this.#read = this.#saved = 0; } }
}
