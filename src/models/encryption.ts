import {
  decryptV4,
  deriveAesGcmKey,
  encryptV4,
  isV4Envelope,
} from "./crypto-v4";

export class Encryption implements EncryptionInterface {
  private password: string;
  private keyId: string;
  private cachedV4Key: CryptoKey | null = null;

  constructor(hash: string, keyId: string) {
    this.password = hash;
    this.keyId = keyId;
  }

  private async getV4Key(): Promise<CryptoKey> {
    if (!this.cachedV4Key) {
      this.cachedV4Key = await deriveAesGcmKey(this.password, this.keyId);
    }
    return this.cachedV4Key;
  }

  async getEncryptedString(data: string): Promise<string> {
    if (!this.password) {
      throw new Error("Cannot encrypt without an active encryption key.");
    }
    const key = await this.getV4Key();
    return encryptV4(data, key);
  }

  async decryptEncSecret(
    entry: OTPEntryInterface
  ): Promise<RawOTPStorage | null> {
    try {
      if (!entry.encData || !isV4Envelope(entry.encData)) {
        return null;
      }

      const key = await this.getV4Key();
      const decryptedData = await decryptV4(entry.encData, key);
      if (!decryptedData) {
        return null;
      }
      return JSON.parse(decryptedData);
    } catch {
      return null;
    }
  }

  getEncryptionStatus(): boolean {
    return this.password ? true : false;
  }

  updateEncryptionPassword(password: string) {
    this.password = password;
    this.cachedV4Key = null;
  }

  setEncryptionKeyId(id: string): void {
    this.keyId = id;
    this.cachedV4Key = null;
  }

  getEncryptionKeyId(): string {
    return this.keyId;
  }
}
