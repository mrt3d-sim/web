/** Texts as a visitor reads them: Astro escapes `&`, quotes and `<`. */
export const decode = (html: string) =>
  html.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&(quot|lt|gt|amp);/g, (_, name: string) => ({ quot: '"', lt: '<', gt: '>', amp: '&' })[name]!);

/** The value of a meta tag, by its `name` or `property`. */
export const meta = (page: string, name: string) => {
  const value = new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)">`).exec(page)?.[1];
  return value === undefined ? undefined : decode(value);
};
