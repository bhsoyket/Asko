/** State outside of components. React and Preact both can follow it. */
export class Store<T> {
  private readonly listeners = new Set<() => void>();

  constructor(private state: T) {}

  // Arrow functions, because hooks take them without their object.
  readonly get = (): T => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  protected set(state: T): void {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}
