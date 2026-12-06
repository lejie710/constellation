/**
 * Where the project is published: the one place an outside address is set.
 *
 * Both are set: the site is published from its public repository. An address
 * may be unset (null), as both were before publication, and while one is
 * nothing on the page pretends to it: an evidence file is named in plain text
 * without a link, and the page carries no address of a link-preview picture.
 */
export interface PublishedAt {
  /** The site's own address, ending in a slash, such as `https://example.org/constellation/`. */
  readonly siteUrl: string | null;
  /**
   * The address under which a file of the repository can be read, ending in
   * a slash: a path inside the repository is put after it.
   */
  readonly repositoryFilesUrl: string | null;
}

export const PUBLISHED_AT: PublishedAt = {
  siteUrl: 'https://lejie710.github.io/constellation/',
  repositoryFilesUrl: 'https://github.com/lejie710/constellation/blob/main/',
};

/** The link-preview picture, a file of the site's own folder. */
export const LINK_PREVIEW_IMAGE = {
  file: 'card.png',
  widthPx: 1200,
  heightPx: 627,
  alt: 'The Earth seen from orbit above Penang with the objects in orbit as points of light, under the question: What is over Penang right now?',
} as const;

/** The address of a repository file, or null while the repository has no public address. */
export function repositoryFileUrl(
  path: string,
  published: PublishedAt = PUBLISHED_AT,
): string | null {
  return published.repositoryFilesUrl === null ? null : published.repositoryFilesUrl + path;
}

/**
 * The tags of the link-preview picture for a page's head, or nothing while
 * the site has no public address: a preview needs a whole address, and a
 * guessed one would point nowhere. `page` is the page's file under the
 * site's address; the main page is the address itself.
 */
export function linkPreviewTags(published: PublishedAt = PUBLISHED_AT, page = ''): string {
  if (published.siteUrl === null) return '';
  const image = published.siteUrl + LINK_PREVIEW_IMAGE.file;
  return [
    `<meta property="og:url" content="${published.siteUrl}${page}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="${String(LINK_PREVIEW_IMAGE.widthPx)}" />`,
    `<meta property="og:image:height" content="${String(LINK_PREVIEW_IMAGE.heightPx)}" />`,
    `<meta property="og:image:alt" content="${LINK_PREVIEW_IMAGE.alt}" />`,
    `<meta name="twitter:image" content="${image}" />`,
  ].join('\n    ');
}
