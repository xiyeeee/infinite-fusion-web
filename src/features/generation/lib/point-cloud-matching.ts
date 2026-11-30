interface SearchNode {
  index: number;
  axis: number;
  parent: SearchNode | null;
  left: SearchNode | null;
  right: SearchNode | null;
  remaining: number;
  used: boolean;
}

export const POINT_CLOUD_MOVE_SECONDS = 0.75;

export interface CloudTransition {
  from: Float32Array;
  target: Float32Array;
  retainedCount: number;
}

/** 将当前可见点与新版本点云进行一对一邻近匹配，避免整团点云瞬间跳变。 */
export const matchPointCloud = (source: Float32Array, target: Float32Array): CloudTransition => {
  const targetCount = target.length / 3;
  const retainedCount = Math.min(source.length / 3, targetCount);

  const buildTree = (indices: number[], depth: number, parent: SearchNode | null): SearchNode | null => {
    if (indices.length === 0) return null;
    const axis = depth % 3;
    indices.sort((first, second) => target[first * 3 + axis] - target[second * 3 + axis] || first - second);
    const middle = Math.floor(indices.length / 2);
    const node: SearchNode = { index: indices[middle], axis, parent, left: null, right: null, remaining: indices.length, used: false };
    node.left = buildTree(indices.slice(0, middle), depth + 1, node);
    node.right = buildTree(indices.slice(middle + 1), depth + 1, node);
    return node;
  };

  const tree = buildTree(Array.from({ length: targetCount }, (_, index) => index), 0, null);
  const used = new Uint8Array(targetCount);
  const from = new Float32Array(target.length);
  const ordered = new Float32Array(target.length);

  for (let sourceIndex = 0; sourceIndex < retainedCount; sourceIndex++) {
    let nearest: SearchNode | null = null;
    let distance = Infinity;
    const search = (node: SearchNode | null): void => {
      if (!node?.remaining || distance === 0) return;
      const offset = node.index * 3;
      if (!node.used) {
        const squaredDistance = [0, 1, 2].reduce((sum, axis) => sum + (source[sourceIndex * 3 + axis] - target[offset + axis]) ** 2, 0);
        if (squaredDistance < distance) {
          distance = squaredDistance;
          nearest = node;
        }
      }
      const difference = source[sourceIndex * 3 + node.axis] - target[offset + node.axis];
      search(difference <= 0 ? node.left : node.right);
      if (difference * difference <= distance) search(difference <= 0 ? node.right : node.left);
    };
    search(tree);
    const selected = nearest as SearchNode | null;
    if (!selected) throw new Error('点云目标匹配失败');
    selected.used = true;
    used[selected.index] = 1;
    let ancestor: SearchNode | null = selected;
    while (ancestor) {
      ancestor.remaining -= 1;
      ancestor = ancestor.parent;
    }
    from.set(source.subarray(sourceIndex * 3, sourceIndex * 3 + 3), sourceIndex * 3);
    ordered.set(target.subarray(selected.index * 3, selected.index * 3 + 3), sourceIndex * 3);
  }

  let cursor = retainedCount;
  used.forEach((matched, index) => {
    if (matched) return;
    ordered.set(target.subarray(index * 3, index * 3 + 3), cursor * 3);
    cursor += 1;
  });
  from.set(ordered.subarray(retainedCount * 3), retainedCount * 3);
  return { from, target: ordered, retainedCount };
};
