package com.quranhub.app;

import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.util.Log;

import java.io.File;
import java.nio.ByteBuffer;

/** Best-effort AAC-LC compression. The caller must retain the source unless this returns true. */
final class OfflineAudioCompressor {
    private static final String TAG = "QuranHubAudioCodec";
    private OfflineAudioCompressor() {}

    static boolean compressMp3ToM4a(File source, File destination) {
        MediaExtractor extractor = new MediaExtractor();
        MediaCodec decoder = null;
        MediaCodec encoder = null;
        MediaMuxer muxer = null;
        boolean muxerStarted = false;
        boolean success = false;
        try {
            extractor.setDataSource(source.getAbsolutePath());
            int track = -1;
            MediaFormat sourceFormat = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat candidate = extractor.getTrackFormat(i);
                String mime = candidate.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    track = i;
                    sourceFormat = candidate;
                    break;
                }
            }
            if (track < 0 || sourceFormat == null) throw new IllegalStateException("No audio track found");
            String sourceMime = sourceFormat.getString(MediaFormat.KEY_MIME);
            int sampleRate = sourceFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            int channels = sourceFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            if (sampleRate < 8000 || channels < 1 || channels > 2) throw new IllegalStateException("Unsupported source audio format");

            MediaFormat encoderFormat = MediaFormat.createAudioFormat("audio/mp4a-latm", sampleRate, channels);
            encoderFormat.setInteger(MediaFormat.KEY_AAC_PROFILE, 2);
            encoderFormat.setInteger(MediaFormat.KEY_BIT_RATE, channels == 1 ? 64000 : 96000);
            encoderFormat.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);

            decoder = MediaCodec.createDecoderByType(sourceMime);
            encoder = MediaCodec.createEncoderByType("audio/mp4a-latm");
            decoder.configure(sourceFormat, null, null, 0);
            encoder.configure(encoderFormat, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            muxer = new MediaMuxer(destination.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            extractor.selectTrack(track);
            decoder.start();
            encoder.start();

            MediaCodec.BufferInfo decodedInfo = new MediaCodec.BufferInfo();
            MediaCodec.BufferInfo encodedInfo = new MediaCodec.BufferInfo();
            boolean extractorDone = false;
            boolean decoderDone = false;
            boolean encoderInputDone = false;
            boolean encoderDone = false;
            int muxerTrack = -1;
            long lastPts = 0;

            while (!encoderDone) {
                if (!extractorDone) {
                    int inputIndex = decoder.dequeueInputBuffer(10000);
                    if (inputIndex >= 0) {
                        ByteBuffer input = decoder.getInputBuffer(inputIndex);
                        if (input == null) throw new IllegalStateException("Decoder input buffer unavailable");
                        input.clear();
                        int size = extractor.readSampleData(input, 0);
                        if (size < 0) {
                            decoder.queueInputBuffer(inputIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            extractorDone = true;
                        } else {
                            long pts = extractor.getSampleTime();
                            decoder.queueInputBuffer(inputIndex, 0, size, Math.max(0, pts), 0);
                            extractor.advance();
                        }
                    }
                }

                if (!decoderDone) {
                    int outputIndex = decoder.dequeueOutputBuffer(decodedInfo, 10000);
                    if (outputIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        // Decoder output format is PCM; the encoder was configured from the source track.
                    } else if (outputIndex >= 0) {
                        ByteBuffer decoded = decoder.getOutputBuffer(outputIndex);
                        if (decodedInfo.size > 0 && decoded != null) {
                            int encoderInputIndex = encoder.dequeueInputBuffer(10000);
                            int inputWaits = 0;
                            while (encoderInputIndex < 0 && inputWaits++ < 10) {
                                encoderInputIndex = encoder.dequeueInputBuffer(10000);
                            }
                            if (encoderInputIndex < 0) throw new IllegalStateException("AAC encoder did not release an input buffer");
                            ByteBuffer encoderInput = encoder.getInputBuffer(encoderInputIndex);
                            if (encoderInput == null || decodedInfo.size > encoderInput.capacity()) {
                                decoder.releaseOutputBuffer(outputIndex, false);
                                throw new IllegalStateException("AAC encoder input buffer is too small");
                            }
                            encoderInput.clear();
                            decoded.position(decodedInfo.offset);
                            decoded.limit(decodedInfo.offset + decodedInfo.size);
                            encoderInput.put(decoded);
                            lastPts = Math.max(lastPts, decodedInfo.presentationTimeUs);
                            encoder.queueInputBuffer(encoderInputIndex, 0, decodedInfo.size,
                                decodedInfo.presentationTimeUs, 0);
                        }
                        if ((decodedInfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                            decoderDone = true;
                            if (!encoderInputDone) {
                                int eosIndex = encoder.dequeueInputBuffer(10000);
                                if (eosIndex >= 0) {
                                    encoder.queueInputBuffer(eosIndex, 0, 0, lastPts + 1, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                                    encoderInputDone = true;
                                }
                            }
                        }
                        decoder.releaseOutputBuffer(outputIndex, false);
                    }
                }

                int encodedIndex = encoder.dequeueOutputBuffer(encodedInfo, 10000);
                if (encodedIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    if (muxerStarted) throw new IllegalStateException("AAC encoder changed format twice");
                    muxerTrack = muxer.addTrack(encoder.getOutputFormat());
                    muxer.start();
                    muxerStarted = true;
                } else if (encodedIndex >= 0) {
                    ByteBuffer encoded = encoder.getOutputBuffer(encodedIndex);
                    if ((encodedInfo.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) encodedInfo.size = 0;
                    if (encodedInfo.size > 0 && encoded != null) {
                        if (!muxerStarted) throw new IllegalStateException("AAC muxer was not initialized");
                        encoded.position(encodedInfo.offset);
                        encoded.limit(encodedInfo.offset + encodedInfo.size);
                        muxer.writeSampleData(muxerTrack, encoded, encodedInfo);
                    }
                    if ((encodedInfo.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) encoderDone = true;
                    encoder.releaseOutputBuffer(encodedIndex, false);
                }

                if (decoderDone && !encoderInputDone) {
                    int eosIndex = encoder.dequeueInputBuffer(10000);
                    if (eosIndex >= 0) {
                        encoder.queueInputBuffer(eosIndex, 0, 0, lastPts + 1, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                        encoderInputDone = true;
                    }
                }
            }
            if (!muxerStarted) throw new IllegalStateException("AAC muxer produced no output track");
            // MediaMuxer writes the finalized MP4 index/container metadata on stop().
            // Validate only after stop(), otherwise the incomplete M4A can be rejected.
            muxer.stop();
            muxerStarted = false;
            success = destination.isFile() && destination.length() > 1024 &&
                isPlayableM4a(destination) && destination.length() < source.length();
        } catch (Exception error) {
            Log.w(TAG, "AAC compression failed; caller should retain the original MP3", error);
        } finally {
            try { extractor.release(); } catch (Exception ignored) { }
            if (decoder != null) { try { decoder.stop(); } catch (Exception ignored) { } try { decoder.release(); } catch (Exception ignored) { } }
            if (encoder != null) { try { encoder.stop(); } catch (Exception ignored) { } try { encoder.release(); } catch (Exception ignored) { } }
            if (muxer != null) { try { if (muxerStarted) muxer.stop(); } catch (Exception ignored) { } try { muxer.release(); } catch (Exception ignored) { } }
            if (!success && destination.exists()) destination.delete();
        }
        return success;
    }

    static boolean isPlayableM4a(File file) {
        if (file == null || !file.isFile() || file.length() < 1024) return false;
        MediaExtractor extractor = new MediaExtractor();
        try {
            extractor.setDataSource(file.getAbsolutePath());
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat format = extractor.getTrackFormat(i);
                String mime = format.getString(MediaFormat.KEY_MIME);
                if (mime == null || !mime.startsWith("audio/")) continue;
                extractor.selectTrack(i);
                int capacity = format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)
                    ? Math.max(65536, format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE)) : 262144;
                ByteBuffer sample = ByteBuffer.allocateDirect(Math.min(capacity, 1048576));
                int samples = 0;
                long previousPts = -1;
                while (true) {
                    sample.clear();
                    int sampleBytes = extractor.readSampleData(sample, 0);
                    if (sampleBytes < 0) break;
                    if (sampleBytes == 0) return false;
                    long pts = extractor.getSampleTime();
                    if (pts >= 0 && previousPts >= 0 && pts < previousPts) return false;
                    if (pts >= 0) previousPts = pts;
                    samples++;
                    if (!extractor.advance()) break;
                }
                return samples >= 3 && previousPts >= 0;
            }
        } catch (Exception ignored) {
        } finally {
            try { extractor.release(); } catch (Exception ignored) { }
        }
        return false;
    }
}
