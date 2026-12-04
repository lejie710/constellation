import { describe, expect, it } from 'vitest';
import {
  LINK_PREVIEW_IMAGE,
  linkPreviewTags,
  PUBLISHED_AT,
  repositoryFileUrl,
} from './published.ts';

describe('where the project is published', () => {
  it('gives no address of a link-preview picture while the site has none', () => {
    expect(linkPreviewTags({ siteUrl: null, repositoryFilesUrl: null })).toBe('');
  });

  it('builds the picture’s address from the site’s one address', () => {
    const tags = linkPreviewTags({ siteUrl: 'https://site.example/c/', repositoryFilesUrl: null });
    expect(tags).toContain(
      `<meta property="og:image" content="https://site.example/c/${LINK_PREVIEW_IMAGE.file}" />`,
    );
    expect(tags).toContain(
      `<meta name="twitter:image" content="https://site.example/c/${LINK_PREVIEW_IMAGE.file}" />`,
    );
    expect(tags).toContain('<meta property="og:url" content="https://site.example/c/" />');
    expect(tags).toContain('og:image:width" content="1200"');
    expect(tags).toContain('og:image:height" content="627"');
  });

  it('gives a second page its own address and the same picture, and none while the site has no address', () => {
    const tags = linkPreviewTags(
      { siteUrl: 'https://site.example/c/', repositoryFilesUrl: null },
      'method.html',
    );
    expect(tags).toContain(
      '<meta property="og:url" content="https://site.example/c/method.html" />',
    );
    expect(tags).toContain(
      `<meta property="og:image" content="https://site.example/c/${LINK_PREVIEW_IMAGE.file}" />`,
    );
    expect(linkPreviewTags({ siteUrl: null, repositoryFilesUrl: null }, 'method.html')).toBe('');
  });

  it('gives a repository file an address only once the repository has one', () => {
    expect(
      repositoryFileUrl('evidence/a.md', { siteUrl: null, repositoryFilesUrl: null }),
    ).toBeNull();
    expect(
      repositoryFileUrl('evidence/a.md', {
        siteUrl: null,
        repositoryFilesUrl: 'https://f.example/',
      }),
    ).toBe('https://f.example/evidence/a.md');
  });

  it('is unset, both addresses, until the project is public', () => {
    expect(PUBLISHED_AT).toEqual({ siteUrl: null, repositoryFilesUrl: null });
  });
});
