export interface TreeNode {
  name: string;
  /** Relative path within the user vault, forward slashes. */
  path: string;
  type: 'file' | 'dir';
  /** Lowercased extension without the dot, for files. */
  ext?: string;
  children?: TreeNode[];
}

export interface SearchHit {
  path: string;
  name: string;
  matchedName: boolean;
  matchedContent: boolean;
  snippet?: string;
}

export interface FileContent {
  path: string;
  name: string;
  ext: string;
  content: string;
  /**
   * Opaque token (mtime + size) used to detect concurrent edits. Absent when a
   * write succeeded but the backend could not be asked for the new metadata —
   * the content is stored, there is just nothing to compare against, so the
   * client's next write force-writes instead of sending a stale baseVersion.
   */
  version?: string;
}
