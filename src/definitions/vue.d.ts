declare module "vue" {
  interface ComponentCustomProperties {
    // Only in Import
    $entries: OTPEntryInterface[];
    $encryption: EncryptionInterface;
    // In all
    i18n: { [key: string]: string };
  }
}

export {};
