import { readFileSync } from 'node:fs';

// While building, save a copy of the public content and images into the site itself.
// Visitors then see the page at once, even while the backend is still waking up.
const ID = 'virtual:snapshot';

const backend = () =>
  process.env.SNAPSHOT_API || readFileSync('src/config.js', 'utf8').match(/API_URL = '([^']*)'/)?.[1];

// A sleeping backend can take about a minute to answer, so wait and try again.
async function get(url) {
  for (let i = 1; ; i += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (err) {
      if (i === 3) throw err;
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

export default function snapshot() {
  let building = false;
  return {
    name: 'portfolio-snapshot',
    configResolved(config) {
      building = config.command === 'build';
    },
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    async load(id) {
      if (id !== `\0${ID}`) return null;
      let data = null;
      const images = {};
      if (building) {
        try {
          const api = backend();
          data = await (await get(`${api}/api/public`)).json();
          if (!data?.profile || !Array.isArray(data.projects)) throw new Error('unexpected answer');
          const paths = [data.profile.photo, ...data.projects.map((p) => p.image)].filter(Boolean);
          await Promise.all(
            paths.map(async (path) => {
              try {
                const file = `assets/snapshot/${path.split('/').pop()}`;
                const source = Buffer.from(await (await get(`${api}${path}`)).arrayBuffer());
                this.emitFile({ type: 'asset', fileName: file, source });
                images[path] = `/${file}`;
              } catch (err) {
                this.warn(`Image not copied (${path}): ${err.message}`);
              }
            })
          );
          console.log(`\nSnapshot: ${data.projects.length} projects, ${Object.keys(images).length} images.`);
        } catch (err) {
          data = null;
          this.warn(`No snapshot, the site will wait for the backend: ${err.message}`);
        }
      }
      return `export const data = ${JSON.stringify(data)};\nexport const images = ${JSON.stringify(images)};`;
    },
  };
}
