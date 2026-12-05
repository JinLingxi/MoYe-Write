const endpoint = "./api/workspace";
const baseKey = "moye-cloud-checkpoint-v1";
const unit = ({ id, name, folder, source, fallback, pinned, color, emoji, order, modified }) => ({
  color, emoji, order, modified,
  id, name: name || "", folder: folder || "", source: source.replace(
    /data:image\/[a-z+\d-]+;base64,[a-z\d+/=]+/gi, "moye-image:embedded-on-other-device"),
  fallback: fallback || "",
  ...(pinned === true ? { pinned } : {}),
});
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const index = (records) => new Map(records.map((item) => [item.id, item]));

export function syncSnapshot(state) {
  return { docs: state.docs.map(unit), folders: state.folders.map(f=>({...f})) };
}

export function mergeWorkspace(local, remote, base) {
  const cloud = index(remote.docs);
  const previous = index(base.docs);
  const mine = index(local.docs);
  const docs = [];
  for (const id of new Set([...mine.keys(), ...cloud.keys()])) {
    const left = mine.get(id), right = cloud.get(id), old = previous.get(id);
    if (left && right) {
      const { pinned: leftPin, ...leftFields } = left;
      const { pinned: rightPin, ...rightFields } = right;
      const { pinned: oldPin, ...oldFields } = old || {};
      const pinned = (leftPin === true) !== (oldPin === true) ? leftPin : rightPin;
      const pin = pinned === true ? { pinned: true } : {};
      if (equal(leftFields, rightFields) || equal(rightFields, oldFields)) docs.push({ ...leftFields, ...pin });
      else if (equal(leftFields, oldFields)) docs.push({ ...rightFields, ...pin });
      else {
        docs.push({ ...leftFields, ...pin });
        docs.push({
          ...rightFields, id: crypto.randomUUID(),
          name: (right.name || right.fallback || right.source.match(/^#\s+(.+)$/m)?.[1] || "未命名文稿") + "（另一设备版本）",
        });
      }
    } else if (equal(left, right) || equal(right, old)) {
      if (left) docs.push(left);
    } else if (equal(left, old)) {
      if (right) docs.push(right);
    } else {
      if (left) docs.push(left);
      if (right) docs.push(right);
    }
  }
  const oldFolders = index(base.folders), remoteFolders = index(remote.folders), localFolders = index(local.folders);
  const folders = [];
  for (const id of new Set([...localFolders.keys(), ...remoteFolders.keys()])) {
    const left = localFolders.get(id), right = remoteFolders.get(id), old = oldFolders.get(id);
    const chosen = equal(left, old) ? right : left || (equal(right, old) ? undefined : right);
    if (chosen) folders.push(chosen);
  }
  const validFolders = new Set(folders.map(({ id }) => id));
  return { docs: docs.map((doc) => doc.folder && !validFolders.has(doc.folder) ? { ...doc, folder: "" } : doc), folders };
}

const empty = { docs: [], folders: [] };

export async function syncDrafts(getState) {
  let baseline = empty;
  try { baseline = JSON.parse(localStorage.getItem(baseKey)) || empty; } catch { /* Start with the remote version. */ }

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error("无法连接同步服务");
    const { state: remote, revision } = await response.json();
    const local = syncSnapshot(getState());
    const next = mergeWorkspace(local, remote || empty, baseline);
    if (!equal(next, remote)) {
      const save = await fetch(endpoint, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: next, revision }),
      });
      if (save.status === 409) continue;
      if (save.status === 413) throw new Error("文稿总大小超过同步容量，可使用文稿包备份");
      if (!save.ok) throw new Error("文稿同步未完成");
    }

    localStorage.setItem(baseKey, JSON.stringify(next));
    const current = syncSnapshot(getState());
    const merged = mergeWorkspace(current, next, local);
    // Keep data URLs in the originating browser, outside the sync payload.
    for (const draft of merged.docs) {
      const original = getState().docs.find(({ id }) => id === draft.id);
      if (original && current.docs.find(({ id }) => id === draft.id)?.source === draft.source) draft.source = original.source;
    }
    return { ...merged, hasLocalChanges: !equal(syncSnapshot(merged), next) };
  }
  throw new Error("其他设备正在同步，请稍后重试");
}
