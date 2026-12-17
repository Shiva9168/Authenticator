import * as CryptoJS from "crypto-js";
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
      return data;
    }
    const key = await this.getV4Key();
    return encryptV4(data, key);
  }

  decryptSecretString(secret: string) {
    try {
      const decryptedSecret = CryptoJS.AES.decrypt(
        secret,
        this.password
      ).toString(CryptoJS.enc.Utf8);

      if (!decryptedSecret) {
        return null;
      }

      if (decryptedSecret.length < 8) {
        return null;
      }

      if (
        !/^[a-z2-7]+=*$/i.test(decryptedSecret) &&
        !/^[0-9a-f]+$/i.test(decryptedSecret) &&
        !/^blz-/.test(decryptedSecret) &&
        !/^bliz-/.test(decryptedSecret) &&
        !/^stm-/.test(decryptedSecret)
      ) {
        return null;
      }

      return decryptedSecret;
    } catch (error) {
      return null;
    }
  }

  async decryptEncSecret(
    entry: OTPEntryInterface
  ): Promise<RawOTPStorage | null> {
    try {
      if (!entry.encData) {
        return null;
      }

      if (isV4Envelope(entry.encData)) {
        const key = await this.getV4Key();
        const decryptedData = await decryptV4(entry.encData, key);
        if (!decryptedData) {
          return null;
        }
        return JSON.parse(decryptedData);
      }

      // Legacy v3 CryptoJS AES-CBC decryption
      const decryptedData = CryptoJS.AES.decrypt(
        entry.encData,
        this.password
      ).toString(CryptoJS.enc.Utf8);

      if (!decryptedData) {
        return null;
      }

      return JSON.parse(decryptedData);
    } catch (error) {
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
