export type Listener<T> = (payload: T) => void;

type ListenerTable<Events> = {
  [K in keyof Events]?: Set<Listener<Events[K]>>;
};

export class EventBus<Events extends object> {
  private listeners: ListenerTable<Events> = {};

  on<K extends keyof Events>(event: K, handler: Listener<Events[K]>): () => void {
    let set = this.listeners[event];
    if (set === undefined) {
      set = new Set<Listener<Events[K]>>();
      this.listeners[event] = set;
    }
    set.add(handler);
    return () => {
      set.delete(handler);
    };
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const set = this.listeners[event];
    if (set === undefined) {
      return;
    }
    for (const handler of [...set]) {
      handler(payload);
    }
  }

  clear(event?: keyof Events): void {
    if (event === undefined) {
      this.listeners = {};
      return;
    }
    this.listeners[event]?.clear();
  }
}
