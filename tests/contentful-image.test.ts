import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { contentfulImageUrl } from '../src/lib/contentful-image';

test('las fotos de Contentful se piden reducidas y en WebP', () => {
    assert.equal(
        contentfulImageUrl('//images.ctfassets.net/sp/id/h/foto.jpg', { width: 520, height: 340 }),
        'https://images.ctfassets.net/sp/id/h/foto.jpg?fm=webp&w=520&h=340&q=80&fit=fill',
    );
    assert.equal(
        contentfulImageUrl('https://images.ctfassets.net/sp/id/h/foto.jpg', { width: 400, height: 360 }),
        'https://images.ctfassets.net/sp/id/h/foto.jpg?fm=webp&w=400&h=360&q=80&fit=fill',
    );
    assert.equal(contentfulImageUrl('//downloads.ctfassets.net/sp/id/h/doc.png', { width: 1, height: 1 }), 'https://downloads.ctfassets.net/sp/id/h/doc.png');
    assert.equal(contentfulImageUrl(undefined, { width: 1, height: 1 }), '/og.png');
});

test('las stories y las destacadas de la portada usan la URL reducida y tienen imagen de reserva', () => {
    const home = readFileSync('src/pages/index.astro', 'utf8');
    const stories = readFileSync('src/components/NewsStories.astro', 'utf8');
    assert.match(home, /contentfulImageUrl\(/);
    assert.match(stories, /src=\{sized\(story\.image, 192, 192\)\}/);
    assert.match(stories, /\?fm=webp&q=72/);
    for (const source of [home, stories]) assert.match(source, /onerror="this\.onerror=null;this\.src='\/og\.png'"/);
});

test('las stories y /noticias leen Contentful a través de la caché', () => {
    const stories = readFileSync('src/components/NewsStories.astro', 'utf8');
    assert.match(stories, /await cached\("contentful:home:stories-v3:es"/);
    assert.match(stories, /tags: \["news", "homepage"/);
    assert.match(readFileSync('src/pages/noticias/index.astro', 'utf8'), /await fetchNewsArchive\(\)/);
    assert.match(readFileSync('src/pages/noticias/[slug].astro', 'utf8'), /src=\{contentfulImageUrl\(featuredImageUrl, \{ width: Math\.min\(featuredImageWidth, 1600\) \}\)\}/);
});

test('las fotos de Contentful se pintan con <img> para que Vercel no les añada ?dpl=', () => {
    for (const file of ['src/components/NewsStories.astro', 'src/pages/index.astro', 'src/pages/noticias/[slug].astro']) {
        assert.doesNotMatch(readFileSync(file, 'utf8'), /<Image\b/, file);
    }
    assert.doesNotMatch(readFileSync('src/components/PlayerOfTheMonthWidget.astro', 'utf8'), /<Image\s+src=\{externalImageUrl\}/);
});
