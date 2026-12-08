import { readFile, writeFile } from "node:fs/promises";
import * as ResEdit from "resedit";
import semver from "semver";

export interface WindowsIdentity {
  name: string;
  appVersion: string;
  appCopyright: string;
  /** Shown as the company in the file properties. */
  author: string;
  description: string;
  /** Contents of an `.ico` file; the executable keeps its icon when omitted. */
  icon?: Uint8Array;
}

const FALLBACK_LANGUAGE = { lang: 1033, codepage: 1200 };

/**
 * Writes what Electron Forge writes into a Windows executable: the version resource (name,
 * description, company, copyright, versions) and the icon. The resources are rewritten in place
 * with `resedit`, which edits the PE file itself, so no Windows machine or Wine is involved.
 */
export const customizeWindowsExecutable = async (
  executable: string,
  identity: WindowsIdentity,
): Promise<void> => {
  // The Electron executable ships signed; the edit drops the signature, as packaging does.
  const exe = ResEdit.NtExecutable.from(await readFile(executable), { ignoreCert: true });
  const resources = ResEdit.NtExecutableResource.from(exe);

  const info =
    ResEdit.Resource.VersionInfo.fromEntries(resources.entries)[0] ??
    ResEdit.Resource.VersionInfo.createEmpty();
  const language = info.getAllLanguagesForStringValues()[0] ?? FALLBACK_LANGUAGE;
  const version = semver.coerce(identity.appVersion);
  if (version) {
    const numeric = `${version.major}.${version.minor}.${version.patch}.0`;
    info.setFileVersion(numeric, language.lang);
    info.setProductVersion(numeric, language.lang);
  }
  // Set the strings last: setting a version also writes its dotted form into the string.
  info.setStringValues(language, {
    CompanyName: identity.author,
    FileDescription: identity.description,
    InternalName: identity.name,
    LegalCopyright: identity.appCopyright,
    OriginalFilename: `${identity.name}.exe`,
    ProductName: identity.name,
    FileVersion: identity.appVersion,
    ProductVersion: identity.appVersion,
  });
  info.outputToResourceEntries(resources.entries);

  if (identity.icon) {
    const iconFile = ResEdit.Data.IconFile.from(identity.icon);
    const group = ResEdit.Resource.IconGroupEntry.fromEntries(resources.entries)[0];
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
      resources.entries,
      group?.id ?? 1,
      group?.lang ?? language.lang,
      iconFile.icons.map((item) => item.data),
    );
  }

  resources.outputResource(exe);
  await writeFile(executable, Buffer.from(exe.generate()));
};

/** The version resource of an executable, for tests and diagnostics. */
export const readWindowsIdentity = async (executable: string) => {
  const exe = ResEdit.NtExecutable.from(await readFile(executable), { ignoreCert: true });
  const resources = ResEdit.NtExecutableResource.from(exe);
  const info = ResEdit.Resource.VersionInfo.fromEntries(resources.entries)[0];
  const language = info?.getAllLanguagesForStringValues()[0];
  return {
    strings: info && language ? info.getStringValues(language) : {},
    fileVersion: info
      ? `${info.fixedInfo.fileVersionMS >>> 16}.${info.fixedInfo.fileVersionMS & 0xffff}.${info.fixedInfo.fileVersionLS >>> 16}.${info.fixedInfo.fileVersionLS & 0xffff}`
      : undefined,
    iconGroups: ResEdit.Resource.IconGroupEntry.fromEntries(resources.entries).length,
  };
};
