/** The source file for a timed scene must name that same exact ID.
 * Legacy generated topics use Scene01Title.tsx for scene-01.
 * Approved authored semantic IDs use Scene-<id>.tsx.
 */
export function sceneSourceId(file) {
  const semantic = /^Scene-([a-z][a-z0-9]*(?:-[a-z0-9]+)*)\.tsx$/.exec(file);
  if (semantic) return semantic[1];
  const numeric = /^Scene(\d+).*\.tsx$/.exec(file);
  return numeric ? `scene-${numeric[1]}` : null;
}
