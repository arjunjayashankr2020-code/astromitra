/* Local stand-in for the Space SDK's actionFields macro: FIELDS.<action>.<field>
 * spreads onto an input as its name attribute. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function actionFields<T = any>(): T {
  return new Proxy(
    {},
    {
      get: () =>
        new Proxy(
          {},
          { get: (_t, field: string) => ({ name: field }) },
        ),
    },
  ) as T;
}
