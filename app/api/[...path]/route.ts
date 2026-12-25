// Any /api address that doesn't exist answers with JSON, not the website's 404 page.
const notFound = () =>
  Response.json({ success: false, message: 'Sorry, we could not find what you were looking for.' }, { status: 404 });

export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
