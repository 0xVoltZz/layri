// Short readable ids for rows created at runtime, such as "t3f9a0c1b2d".
export const newId = (prefix: string) => `${prefix}${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
