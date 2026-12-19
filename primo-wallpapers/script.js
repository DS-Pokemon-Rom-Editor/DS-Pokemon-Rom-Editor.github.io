// WORD_COUNT and PASSWORD_WORDS come from words.js

// Undoes ov02_0224CA58. The bytes rotate as one big-endian number.
function rotateLeft(buffer, length, bits) {
    bits = bits & 0xFF;
    for (let i = 0; i < bits; i++) {
        const msb = (buffer[0] >> 7) & 1;
        for (let j = 0; j < length - 1; j++) {
            buffer[j] = ((buffer[j] << 1) | ((buffer[j + 1] >> 7) & 1)) & 0xFF;
        }
        buffer[length - 1] = ((buffer[length - 1] << 1) | msb) & 0xFF;
    }
}

// Same as ov02_0224CA58
function rotateRight(buffer, length, bits) {
    bits = bits & 0xFF;
    for (let i = 0; i < bits; i++) {
        const lsb = buffer[length - 1] & 1;
        for (let j = length - 1; j > 0; j--) {
            buffer[j] = ((buffer[j] >> 1) | ((buffer[j - 1] & 1) << 7)) & 0xFF;
        }
        buffer[0] = ((buffer[0] >> 1) | (lsb << 7)) & 0xFF;
    }
}

// Copies the high nibble into the low one (0xAB gives 0xAA)
function transformByte(b) {
    return ((b & 0xF0) | ((b >> 4) & 0x0F)) & 0xFF;
}

// Word indices, or null if the first byte is past the word list
function generatePassword(trainerID, wallpaper) {
    if (trainerID < 0 || trainerID > 65535) {
        throw new Error("Trainer ID must be 0 to 65535.");
    }
    if (wallpaper < 0 || wallpaper > 7) {
        throw new Error("Wallpaper must be 1 to 8.");
    }

    // 6 in the high nibble marks a wallpaper password.
    const byte0 = 0x60 | wallpaper;
    const byte1 = ((trainerID >> 8) & 0xFF) ^ byte0;
    const byte2 = (trainerID & 0xFF) ^ byte0;

    // The game's checksum with the XORs cancelled out
    const trainerID_hi = (trainerID >> 8) & 0xFF;
    const trainerID_lo = trainerID & 0xFF;
    const byte3 = (trainerID_lo * (byte0 + trainerID_hi)) & 0xFF;

    const buffer = new Uint8Array([byte0, byte1, byte2, byte3]);

    rotateLeft(buffer, 3, byte3 & 0x0F);

    const xorVal = transformByte(byte3);
    buffer[0] ^= xorVal;
    buffer[1] ^= xorVal;
    buffer[2] ^= xorVal;

    rotateLeft(buffer, 4, 5);

    const deltas = Array.from(buffer);
    const indices = new Array(4);
    indices[0] = deltas[0];

    if (indices[0] >= WORD_COUNT) {
        return null;
    }

    for (let i = 1; i < 4; i++) {
        indices[i] = (indices[i - 1] + deltas[i]) % WORD_COUNT;
    }

    return indices;
}

// ov02_0224CAB8. Returns the wallpaper, or -1
function verifyPassword(indices, trainerID) {
    const deltas = new Uint8Array(4);

    if (indices[0] > 255) {
        return -1;
    }
    deltas[0] = indices[0];

    for (let i = 1; i < 4; i++) {
        let diff;
        if (indices[i] >= indices[i - 1]) {
            diff = indices[i] - indices[i - 1];
        } else {
            diff = WORD_COUNT - (indices[i - 1] - indices[i]);
        }
        if (diff > 255) {
            return -1;
        }
        deltas[i] = diff;
    }

    const buffer = deltas;

    rotateRight(buffer, 4, 5);

    const byte3 = buffer[3];

    const xorVal = transformByte(byte3);
    buffer[0] ^= xorVal;
    buffer[1] ^= xorVal;
    buffer[2] ^= xorVal;

    rotateRight(buffer, 3, byte3 & 0x0F);

    const byte0 = buffer[0];
    const byte1 = buffer[1];
    const byte2 = buffer[2];

    if ((byte0 & 0x0F) >= 8) {
        return -1;
    }

    if (((byte0 & 0xF0) >> 4) !== 6) {
        return -1;
    }

    const decodedID = ((byte1 ^ byte0) << 8) | (byte2 ^ byte0);
    if (decodedID !== trainerID) {
        return -1;
    }

    const expectedChecksum = ((byte2 ^ byte0) * (byte0 + (byte1 ^ byte0))) & 0xFF;
    if (byte3 !== expectedChecksum) {
        return -1;
    }

    return byte0 & 0x0F;
}

function indicesToWords(indices) {
    return indices.map(idx => {
        if (idx < 0 || idx >= PASSWORD_WORDS.length) {
            return "???";
        }
        return PASSWORD_WORDS[idx];
    });
}

function wordsToIndices(words) {
    return words.map(word => {
        const upperWord = word.toUpperCase().trim();
        const idx = PASSWORD_WORDS.findIndex(w => w.toUpperCase() === upperWord);
        return idx;
    });
}

document.addEventListener('DOMContentLoaded', function() {
    const generateBtn = document.getElementById('generateBtn');
    const trainerIdInput = document.getElementById('trainerId');
    const wallpaperSelect = document.getElementById('wallpaper');
    const outputSection = document.getElementById('outputSection');
    const errorSection = document.getElementById('errorSection');
    const errorMessage = document.getElementById('errorMessage');

    generateBtn.addEventListener('click', function() {
        outputSection.style.display = 'none';
        errorSection.style.display = 'none';

        const trainerID = parseInt(trainerIdInput.value, 10);
        const wallpaper = parseInt(wallpaperSelect.value, 10);

        if (isNaN(trainerID) || trainerID < 0 || trainerID > 65535) {
            errorMessage.textContent = "Trainer ID must be 0 to 65535.";
            errorSection.style.display = 'block';
            return;
        }

        try {
            const indices = generatePassword(trainerID, wallpaper);

            if (!indices) {
                errorMessage.textContent = "No password exists for this Trainer ID and wallpaper.";
                errorSection.style.display = 'block';
                return;
            }

            const verified = verifyPassword(indices, trainerID);
            if (verified !== wallpaper) {
                console.warn("Password check gave wallpaper", verified, "instead of", wallpaper, "for word indices", indices);
            }

            const words = indicesToWords(indices);
            document.getElementById('word1').textContent = words[0];
            document.getElementById('word2').textContent = words[1];
            document.getElementById('word3').textContent = words[2];
            document.getElementById('word4').textContent = words[3];

            outputSection.style.display = 'block';

        } catch (e) {
            errorMessage.textContent = e.message;
            errorSection.style.display = 'block';
        }
    });

    trainerIdInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            generateBtn.click();
        }
    });
});
