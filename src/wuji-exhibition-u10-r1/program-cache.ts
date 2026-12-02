export function createLru<T>(limit: number) {
  const values = new Map<string, T>();
  const order: string[] = [];
  return {
    get(id: string, load: () => T): T {
      const hit = values.get(id);
      if (hit) {
        const at = order.indexOf(id);
        if (at >= 0) order.splice(at, 1);
        order.push(id);
        return hit;
      }
      const value = load();
      values.set(id, value);
      order.push(id);
      while (order.length > limit) {
        const oldest = order.shift();
        if (oldest) values.delete(oldest);
      }
      return value;
    },
    size: () => values.size,
  };
}
