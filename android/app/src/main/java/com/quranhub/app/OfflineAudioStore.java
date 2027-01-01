package com.quranhub.app;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.CipherInputStream;
import javax.crypto.CipherOutputStream;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** AES-GCM storage for downloaded recitations. Files are readable only by the app UID. */
final class OfflineAudioStore {
    private static final String KEY_ALIAS = "QuranHubOfflineAudioKey";
    private static final byte[] MAGIC = new byte[]{'Q','H','A','1'};
    private OfflineAudioStore() {}

    static SecretKey getOrCreateKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        java.security.Key existing = store.getKey(KEY_ALIAS, null);
        if (existing instanceof SecretKey) return (SecretKey) existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build());
        return generator.generateKey();
    }

    static boolean isEncryptedFile(File file) {
        if (file == null || !file.isFile() || file.length() < 32) return false;
        try (InputStream input = new FileInputStream(file)) {
            byte[] header = new byte[16];
            int offset = 0;
            while (offset < header.length) {
                int count = input.read(header, offset, header.length - offset);
                if (count < 0) return false;
                offset += count;
            }
            for (int i = 0; i < MAGIC.length; i++) if (header[i] != MAGIC[i]) return false;
            return true;
        } catch (Exception ignored) { return false; }
    }

    static void encrypt(File source, File destination) throws Exception {
        SecretKey key = getOrCreateKey();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        // The key requires randomized encryption, so Android Keystore must generate
        // the nonce. Supplying our own IV here can be rejected by the Keystore provider.
        cipher.init(Cipher.ENCRYPT_MODE, key);
        byte[] iv = cipher.getIV();
        if (iv == null || iv.length != 12) throw new IllegalStateException("Android Keystore returned an invalid GCM IV");
        File parent = destination.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IllegalStateException("Cannot create private audio directory");
        try (FileOutputStream raw = new FileOutputStream(destination)) {
            raw.write(MAGIC);
            raw.write(iv);
            try (CipherOutputStream encrypted = new CipherOutputStream(raw, cipher);
                 FileInputStream input = new FileInputStream(source)) {
                byte[] buffer = new byte[65536];
                int count;
                while ((count = input.read(buffer)) != -1) encrypted.write(buffer, 0, count);
            }
        }
        if (!isEncryptedFile(destination)) throw new IllegalStateException("Encrypted audio file failed its header check");
    }

    static InputStream openDecrypted(File encryptedFile) throws Exception {
        if (!isEncryptedFile(encryptedFile)) throw new IllegalStateException("Encrypted audio file is invalid");
        FileInputStream raw = new FileInputStream(encryptedFile);
        try {
            byte[] header = new byte[16];
            int offset = 0;
            while (offset < header.length) {
                int count = raw.read(header, offset, header.length - offset);
                if (count < 0) throw new IllegalStateException("Encrypted audio header is incomplete");
                offset += count;
            }
            byte[] iv = new byte[12];
            System.arraycopy(header, 4, iv, 0, iv.length);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), new GCMParameterSpec(128, iv));
            return new CipherInputStream(raw, cipher);
        } catch (Exception error) {
            raw.close();
            throw error;
        }
    }

    static void decryptToFile(File encrypted, File destination) throws Exception {
        File parent = destination.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IllegalStateException("Cannot create private audio cache");
        File temporary = File.createTempFile("qha_decrypt_", ".part", parent);
        boolean success = false;
        try (InputStream input = openDecrypted(encrypted);
             FileOutputStream output = new FileOutputStream(temporary)) {
            byte[] buffer = new byte[65536];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            output.getFD().sync();
            if (!temporary.renameTo(destination)) {
                try (FileInputStream copyIn = new FileInputStream(temporary);
                     FileOutputStream copyOut = new FileOutputStream(destination)) {
                    while ((count = copyIn.read(buffer)) != -1) copyOut.write(buffer, 0, count);
                    copyOut.getFD().sync();
                }
            }
            success = destination.isFile() && destination.length() > 0;
        } finally {
            if (temporary.exists()) temporary.delete();
            if (!success && destination.exists()) destination.delete();
        }
    }
}
