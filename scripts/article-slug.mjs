// A shared, editorially chosen English identifier. It must not depend on a mutable title.
export function checkSlug(slug) {
  if (typeof slug !== 'string' || slug.length > 48 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error('Use a short English article slug (a-z, digits and hyphens, max 48 characters), e.g. agent-payment-risk');
  }
  return slug;
}
