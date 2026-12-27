import { type Dish, type Restaurant, sanitiseName, sanitiseUntrustedText } from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { dishTerms, wordsOf } from "./query.ts";

const MAX_AGE_MS = 60_000;

export interface Catalog {
  restaurants: Map<string, Restaurant & { descriptionFiltered: boolean }>;
  dishesByRestaurant: Map<string, Dish[]>;
  /** Every word that finds a dish. */
  dishWords: Set<string>;
  /** The same, and the cuisines. A typo is read as one of these. */
  menuWords: Set<string>;
}

/**
 * Search runs in memory, which keeps it fast. Entries can be up to a minute old, so anything that
 * changes a cart or places an order reads the dish and restaurant from the database instead.
 */
export class CatalogCache {
  readonly #db: Database;
  #loading: Promise<Catalog> | null = null;
  #loadedAt = 0;

  constructor(db: Database) {
    this.#db = db;
  }

  /** Requests that arrive during a load share it. A failed load is retried by the next request. */
  get(): Promise<Catalog> {
    if (!this.#loading || Date.now() - this.#loadedAt > MAX_AGE_MS) {
      this.#loadedAt = Date.now();
      const loading = this.#load();
      this.#loading = loading;
      loading.catch(() => {
        if (this.#loading === loading) this.#loading = null;
      });
    }
    return this.#loading;
  }

  async #load(): Promise<Catalog> {
    const [restaurants, dishes] = await Promise.all([
      this.#db.select().from(schema.restaurants).orderBy(schema.restaurants.id),
      this.#db.select().from(schema.dishes).orderBy(schema.dishes.id),
    ]);
    const dishWords = new Set(dishes.flatMap((dish) => dishTerms(dish.name)));
    const cuisines = new Set(restaurants.flatMap(({ cuisine }) => wordsOf(cuisine)));
    return {
      restaurants: new Map(
        restaurants.map((row) => {
          const { text, signals } = sanitiseUntrustedText(row.description);
          const names = { name: sanitiseName(row.name), cuisine: sanitiseName(row.cuisine) };
          const safe = { ...names, description: text, descriptionFiltered: signals.length > 0 };
          return [row.id, { ...row, ...safe }];
        }),
      ),
      dishesByRestaurant: Map.groupBy(
        dishes.map((dish) => ({ ...dish, name: sanitiseName(dish.name) })),
        (dish) => dish.restaurant_id,
      ),
      dishWords,
      menuWords: dishWords.union(cuisines),
    };
  }
}
