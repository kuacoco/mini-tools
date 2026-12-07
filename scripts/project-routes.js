// Tooling-only route inventory: include normal subpackages as well as the main package.
function projectRoutes(app) {
  return [...app.pages, ...(app.subPackages || []).flatMap(pack => pack.pages.map(page => `${pack.root}/${page}`))]
}
module.exports = { projectRoutes }
