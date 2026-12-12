import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { deflateRawSync } from 'node:zlib';

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const time =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { time, dosDate };
}

function createZip(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const { time, dosDate } = dosDateTime(new Date());
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name.replace(/\\/g, '/'));
    const raw = entry.data;
    const compressed = deflateRawSync(raw);
    const useStore = compressed.length >= raw.length;
    const method = useStore ? 0 : 8;
    const payload = useStore ? raw : compressed;
    const crc = crc32(raw);

    const localHeader = new ArrayBuffer(30);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, method, true);
    lv.setUint16(10, time, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, payload.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);

    localChunks.push(new Uint8Array(localHeader), nameBytes, payload);

    const centralHeader = new ArrayBuffer(46);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, payload.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);

    centralChunks.push(new Uint8Array(centralHeader), nameBytes);
    offset += 30 + nameBytes.length + payload.length;
  }

  let centralSize = 0;
  for (const chunk of centralChunks) centralSize += chunk.length;

  const endRecord = new ArrayBuffer(22);
  const ev = new DataView(endRecord);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + 22;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const chunk of localChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  for (const chunk of centralChunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  output.set(new Uint8Array(endRecord), cursor);
  return output;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeUrl(input: string | { url?: string } | undefined): string | undefined {
  const raw = typeof input === 'string' ? input : input?.url;
  if (!raw) return undefined;
  let url = raw.trim().replace(/^git\+/, '');
  if (/^github:/i.test(url)) url = `https://github.com/${url.slice(7)}`;
  else if (/^[\w.-]+\/[\w.-]+$/.test(url)) url = `https://github.com/${url}`; // "owner/repo" shorthand
  return url.replace(/\.git$/i, '');
}

function rewriteReadmeRelativeImages(
  markdown: string,
  repositoryUrl: string | undefined
): string {
  if (!repositoryUrl) return markdown;
  const ghMatch = /^https?:\/\/github\.com\/([^/]+)\/([^/#?]+)/i.exec(repositoryUrl);
  if (!ghMatch) return markdown;
  const rawBase = `https://raw.githubusercontent.com/${ghMatch[1]}/${ghMatch[2]}/master/`;

  return markdown.replace(
    /(!\[[^\]]*\]\()([^)\s]+)(\s*(?:"[^"]*"|'[^']*')?\))/g,
    (full, prefix: string, target: string, suffix: string) => {
      if (/^(?:https?:|data:|#|\/)/i.test(target)) {
        return full;
      }
      const cleaned = target.replace(/^\.\//, '');
      return `${prefix}${rawBase}${cleaned}${suffix}`;
    }
  );
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  const pkgRaw = await readFile(join(rootDir, 'package.json'), 'utf8');
  const pkg = JSON.parse(pkgRaw) as {
    name: string;
    publisher: string;
    version: string;
    main?: string;
    extensionKind?: string | string[];
    icon?: string;
    license?: string;
    repository?: string | { type?: string; url?: string };
    bugs?: string | { url?: string };
    homepage?: string;
    pricing?: string;
    keywords?: string[];
    engines?: { vscode?: string };
    categories?: string[];
    galleryBanner?: {
      color?: string;
      theme?: string;
    };
  };
  const nlsRaw = await readFile(join(rootDir, 'package.nls.json'), 'utf8');
  const nls = JSON.parse(nlsRaw) as Record<string, string>;

  const displayName = nls.displayName ?? pkg.name;
  const description = nls.description ?? '';
  const vsixName = `${pkg.name}-${pkg.version}.vsix`;
  const outPath = join(rootDir, vsixName);
  const iconRelPath = pkg.icon ? pkg.icon.replace(/^\.\//, '').replace(/\\/g, '/') : undefined;
  const hasIcon = Boolean(iconRelPath && existsSync(join(rootDir, iconRelPath)));
  const hasReadme = existsSync(join(rootDir, 'README.md'));
  const hasChangelog = existsSync(join(rootDir, 'CHANGELOG.md'));
  const hasLicense = existsSync(join(rootDir, 'LICENSE.txt'));
  const engineVersion = pkg.engines?.vscode ?? '^1.80.0';
  const tags = (pkg.keywords ?? []).slice(0, 30).join(',');

  const requiredFiles = [
    'package.json',
    'package.nls.json',
    'dist/extension.js',
    'dist/webview.js',
    'dist/webview.css',
  ];
  for (const relPath of requiredFiles) {
    if (!existsSync(join(rootDir, relPath))) {
      throw new Error(`Missing required package file: ${relPath}`);
    }
  }

  const candidateFiles = [
    'package.json',
    'package.nls.json',
    'package.nls.zh-cn.json',
    'README.md',
    'CHANGELOG.md',
    'LICENSE.txt',
    'dist/extension.js',
    'dist/webview.js',
    'dist/webview.css',
  ];
  if (hasIcon && iconRelPath) {
    candidateFiles.push(iconRelPath);
  }

  const entries: ZipEntry[] = [];
  const encoder = new TextEncoder();

  const contentTypesXml = `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension=".json" ContentType="application/json" />
  <Default Extension=".js" ContentType="application/javascript" />
  <Default Extension=".css" ContentType="text/css" />
  <Default Extension=".md" ContentType="text/markdown" />
  <Default Extension=".txt" ContentType="text/plain" />
  <Default Extension=".png" ContentType="image/png" />
  <Default Extension=".vsixmanifest" ContentType="text/xml" />
</Types>
`;

  const tagsTag = tags ? `\n    <Tags>${escapeXml(tags)}</Tags>` : '';
  const licenseTag = hasLicense ? `\n    <License>extension/LICENSE.txt</License>` : '';
  const iconMetadataTag =
    hasIcon && iconRelPath
      ? `\n    <Icon>extension/${escapeXml(iconRelPath)}</Icon>`
      : '';

  const extensionKindValue = Array.isArray(pkg.extensionKind)
    ? pkg.extensionKind.join(',')
    : typeof pkg.extensionKind === 'string' && pkg.extensionKind.trim().length > 0
      ? pkg.extensionKind.trim()
      : 'ui,workspace';

  const propertiesList: Array<{ id: string; value: string }> = [
    { id: 'Microsoft.VisualStudio.Code.Engine', value: engineVersion },
    { id: 'Microsoft.VisualStudio.Code.ExtensionDependencies', value: '' },
    { id: 'Microsoft.VisualStudio.Code.ExtensionPack', value: '' },
    { id: 'Microsoft.VisualStudio.Code.ExtensionKind', value: extensionKindValue },
    { id: 'Microsoft.VisualStudio.Code.LocalizedLanguages', value: '' },
  ];
  if (pkg.main) {
    propertiesList.push({ id: 'Microsoft.VisualStudio.Code.ExecutesCode', value: 'true' });
  }
  if (pkg.galleryBanner?.color) {
    propertiesList.push({
      id: 'Microsoft.VisualStudio.Services.Branding.Color',
      value: pkg.galleryBanner.color,
    });
  }
  if (pkg.galleryBanner?.theme) {
    propertiesList.push({
      id: 'Microsoft.VisualStudio.Services.Branding.Theme',
      value: pkg.galleryBanner.theme,
    });
  }

  const repositoryUrl = normalizeUrl(pkg.repository);
  const bugsUrl =
    normalizeUrl(pkg.bugs) ??
    (repositoryUrl && /github\.com/i.test(repositoryUrl) ? `${repositoryUrl}/issues` : undefined);
  const homepageUrl = pkg.homepage?.trim() || undefined;
  if (repositoryUrl) {
    propertiesList.push(
      { id: 'Microsoft.VisualStudio.Services.Links.Source', value: repositoryUrl },
      { id: 'Microsoft.VisualStudio.Services.Links.Getstarted', value: repositoryUrl },
      /github\.com/i.test(repositoryUrl)
        ? { id: 'Microsoft.VisualStudio.Services.Links.GitHub', value: repositoryUrl }
        : { id: 'Microsoft.VisualStudio.Services.Links.Repository', value: repositoryUrl }
    );
  }
  if (bugsUrl) {
    propertiesList.push({ id: 'Microsoft.VisualStudio.Services.Links.Support', value: bugsUrl });
  }
  if (homepageUrl) {
    propertiesList.push({ id: 'Microsoft.VisualStudio.Services.Links.Learn', value: homepageUrl });
  }
  propertiesList.push(
    { id: 'Microsoft.VisualStudio.Services.GitHubFlavoredMarkdown', value: 'true' },
    { id: 'Microsoft.VisualStudio.Services.Content.Pricing', value: pkg.pricing ?? 'Free' }
  );

  const propertiesXml = propertiesList
    .map((p) => `      <Property Id="${escapeXml(p.id)}" Value="${escapeXml(p.value)}" />`)
    .join('\n');

  const assetLines: string[] = [
    `    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />`,
  ];
  if (hasReadme) {
    assetLines.push(
      `    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />`
    );
  }
  if (hasChangelog) {
    assetLines.push(
      `    <Asset Type="Microsoft.VisualStudio.Services.Content.Changelog" Path="extension/CHANGELOG.md" Addressable="true" />`
    );
  }
  if (hasLicense) {
    assetLines.push(
      `    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true" />`
    );
  }
  if (hasIcon && iconRelPath) {
    assetLines.push(
      `    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/${escapeXml(iconRelPath)}" Addressable="true" />`
    );
  }

  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="${escapeXml(pkg.name)}" Version="${escapeXml(pkg.version)}" Publisher="${escapeXml(pkg.publisher)}" />
    <DisplayName>${escapeXml(displayName)}</DisplayName>
    <Description xml:space="preserve">${escapeXml(description)}</Description>${tagsTag}
    <Categories>${escapeXml((pkg.categories ?? ['Other']).join(','))}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
${propertiesXml}
    </Properties>${licenseTag}${iconMetadataTag}
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
${assetLines.join('\n')}
  </Assets>
</PackageManifest>
`;

  entries.push({ name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) });
  entries.push({ name: 'extension.vsixmanifest', data: encoder.encode(manifestXml) });

  for (const relPath of candidateFiles) {
    const absPath = join(rootDir, relPath);
    if (!existsSync(absPath)) continue;
    let data: Uint8Array;
    if (relPath === 'README.md') {
      const readmeText = await readFile(absPath, 'utf8');
      data = encoder.encode(rewriteReadmeRelativeImages(readmeText, repositoryUrl));
    } else {
      data = await readFile(absPath);
    }
    entries.push({
      name: `extension/${relative(rootDir, absPath).replace(/\\/g, '/')}`,
      data,
    });
  }

  const zipBytes = createZip(entries);
  await writeFile(outPath, zipBytes);
  console.log(`[package] Created ${vsixName} (${(zipBytes.length / 1024).toFixed(1)} KB, ${entries.length} entries)`);
}

await main();
