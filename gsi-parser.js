/**
 * Leica Geosystems GSI (Geo Serial Interface) Parser & Exporter
 * Supports GSI-8 and GSI-16 formats for Total Stations and Digital Levels.
 */

const GSI_WORD_DEFINITIONS = {
  '11': { label: 'Point ID', shortLabel: 'Point ID', type: 'id' },
  '12': { label: 'Instrument Serial No.', shortLabel: 'Serial No.', type: 'text' },
  '13': { label: 'Instrument Type', shortLabel: 'Instrument', type: 'text' },
  '18': { label: 'Time (Format 1)', shortLabel: 'Time', type: 'time' },
  '19': { label: 'Date / Time', shortLabel: 'Date/Time', type: 'datetime' },
  '21': { label: 'Horizontal Angle (Hz)', shortLabel: 'Hz Angle', type: 'angle' },
  '22': { label: 'Vertical Angle (V)', shortLabel: 'V Angle', type: 'angle' },
  '25': { label: 'Hz Angle (Unoriented)', shortLabel: 'Hz (Unor.)', type: 'angle' },
  '31': { label: 'Slope Distance', shortLabel: 'Slope Dist', type: 'distance' },
  '32': { label: 'Horizontal Distance', shortLabel: 'Horiz Dist', type: 'distance' },
  '33': { label: 'Height Difference / Staff', shortLabel: 'Height Diff', type: 'distance' },
  '331': { label: 'Backsight Staff Reading', shortLabel: 'Backsight', type: 'distance' },
  '332': { label: 'Foresight Staff Reading', shortLabel: 'Foresight', type: 'distance' },
  '333': { label: 'Intermediate Sight', shortLabel: 'Inter. Sight', type: 'distance' },
  '335': { label: 'Backsight 2 Reading', shortLabel: 'Backsight 2', type: 'distance' },
  '336': { label: 'Foresight 2 Reading', shortLabel: 'Foresight 2', type: 'distance' },
  '41': { label: 'Code / Block Header', shortLabel: 'Code', type: 'code' },
  '42': { label: 'Info 1', shortLabel: 'Info 1', type: 'text' },
  '43': { label: 'Info 2', shortLabel: 'Info 2', type: 'text' },
  '44': { label: 'Info 3', shortLabel: 'Info 3', type: 'text' },
  '45': { label: 'Info 4', shortLabel: 'Info 4', type: 'text' },
  '46': { label: 'Info 5', shortLabel: 'Info 5', type: 'text' },
  '47': { label: 'Info 6', shortLabel: 'Info 6', type: 'text' },
  '48': { label: 'Info 7', shortLabel: 'Info 7', type: 'text' },
  '49': { label: 'Info 8', shortLabel: 'Info 8', type: 'text' },
  '51': { label: 'Constants (PPM / Prism)', shortLabel: 'PPM/Prism', type: 'constants' },
  '52': { label: 'Measurements / Std Dev', shortLabel: 'Meas/StdDev', type: 'text' },
  '53': { label: 'Deviation', shortLabel: 'Deviation', type: 'distance' },
  '57': { label: 'Leveling Info', shortLabel: 'Level Info', type: 'distance' },
  '571': { label: 'Standard Deviation', shortLabel: 'Std Dev', type: 'distance' },
  '572': { label: 'Reading Difference', shortLabel: 'Diff', type: 'distance' },
  '573': { label: 'Distance Balance', shortLabel: 'Dist Balance', type: 'distance' },
  '574': { label: 'Total Distance', shortLabel: 'Total Dist', type: 'distance' },
  '58': { label: 'Prism Constant', shortLabel: 'Prism Const', type: 'distance' },
  '59': { label: 'PPM', shortLabel: 'PPM', type: 'text' },
  '71': { label: 'Point Code', shortLabel: 'Pt Code', type: 'text' },
  '72': { label: 'Attribute 1', shortLabel: 'Attr 1', type: 'text' },
  '73': { label: 'Attribute 2', shortLabel: 'Attr 2', type: 'text' },
  '74': { label: 'Attribute 3', shortLabel: 'Attr 3', type: 'text' },
  '75': { label: 'Attribute 4', shortLabel: 'Attr 4', type: 'text' },
  '81': { label: 'Target Easting (E)', shortLabel: 'Easting (E)', type: 'coord' },
  '82': { label: 'Target Northing (N)', shortLabel: 'Northing (N)', type: 'coord' },
  '83': { label: 'Target Elevation (H)', shortLabel: 'Elevation (H)', type: 'coord' },
  '84': { label: 'Station Easting (E0)', shortLabel: 'Stn Easting', type: 'coord' },
  '85': { label: 'Station Northing (N0)', shortLabel: 'Stn Northing', type: 'coord' },
  '86': { label: 'Station Elevation (H0)', shortLabel: 'Stn Elev', type: 'coord' },
  '87': { label: 'Target Height (hr)', shortLabel: 'Target Ht', type: 'distance' },
  '88': { label: 'Instrument Height (hi)', shortLabel: 'Inst Ht', type: 'distance' },
};

const GSI_UNIT_MAP = {
  '0': { unit: 'm', divisor: 1000, decimals: 3, kind: 'length' },
  '1': { unit: 'ft', divisor: 1000, decimals: 3, kind: 'length' },
  '2': { unit: 'gon', divisor: 100000, decimals: 5, kind: 'angle' },
  '3': { unit: 'deg', divisor: 100000, decimals: 5, kind: 'angle' },
  '4': { unit: 'DMS', divisor: 1, decimals: 1, kind: 'dms' },
  '5': { unit: 'mil', divisor: 10000, decimals: 4, kind: 'angle' },
  '6': { unit: 'm', divisor: 10000, decimals: 4, kind: 'length' },
  '7': { unit: 'ft', divisor: 10000, decimals: 4, kind: 'length' },
  '8': { unit: 'm', divisor: 100000, decimals: 5, kind: 'length' },
};

/**
 * Strip leading zeros from alphanumeric IDs while preserving "0" or decimal strings.
 */
function trimLeadingZeros(str) {
  const cleaned = str.trim();
  if (!cleaned) return '';
  if (/^\?\.*/.test(cleaned)) return cleaned;
  const trimmed = cleaned.replace(/^0+(?=[A-Za-z0-9])/, '');
  return trimmed === '' ? '0' : trimmed;
}

/**
 * Format sexagesimal angle value (unit code 4).
 * Standard GSI-8: DDDMMSSs (8 digits) -> DDD°MM'SS.s"
 * GSI-16: can have more trailing decimal digits.
 */
function formatDMS(sign, rawDigits) {
  const digits = rawDigits.trim();
  if (!/^\d+$/.test(digits) || digits.length < 7) {
    return (sign === '-' ? '-' : '') + digits;
  }
  const deg = digits.slice(0, 3);
  const min = digits.slice(3, 5);
  const secInt = digits.slice(5, 7);
  const secFrac = digits.slice(7) || '0';
  const prefix = sign === '-' ? '-' : '';
  return `${prefix}${parseInt(deg, 10)}°${min}'${secInt}.${secFrac}"`;
}

/**
 * Convert sexagesimal angle to decimal degrees for numeric analysis if needed.
 */
function dmsToDecimal(sign, rawDigits) {
  const digits = rawDigits.trim();
  if (!/^\d+$/.test(digits) || digits.length < 7) return null;
  const deg = parseInt(digits.slice(0, 3), 10);
  const min = parseInt(digits.slice(3, 5), 10);
  const sec = parseFloat(`${digits.slice(5, 7)}.${digits.slice(7) || '0'}`);
  const val = deg + min / 60 + sec / 3600;
  return sign === '-' ? -val : val;
}

/**
 * Format WI 19 (Date/Time: MMDDHHMM in GSI-8).
 */
function formatDateTime(rawDigits) {
  const d = rawDigits.trim();
  if (/^\d{8}$/.test(d)) {
    return `${d.slice(0, 2)}-${d.slice(2, 4)} ${d.slice(4, 6)}:${d.slice(6, 8)}`;
  }
  return d;
}

/**
 * Tokenize a single GSI line into raw word strings.
 * Handles spaces embedded inside text words (e.g., `47....+TS10 3"  `).
 */
function tokenizeGSILine(line) {
  const isGSI16 = line.startsWith('*');
  const content = isGSI16 ? line.slice(1) : line;

  // Find all start indices of GSI words:
  // A GSI word starts at index 0 or right after whitespace, with:
  // 2 digits (WI) + 4 info chars ([0-9A-Za-z.]) + sign/start char ([+-] or digit for rare un-signed words like 88..00000001510)
  const wordStartRegex = /(?:^|\s)(\d{2}[0-9A-Za-z.]{4}(?:[+-]|\d{8,}))/g;
  const starts = [];
  let match;

  while ((match = wordStartRegex.exec(content)) !== null) {
    const startIdx = match.index + (match[0].startsWith(' ') || match[0].startsWith('\t') ? 1 : 0);
    starts.push(startIdx);
  }

  if (starts.length === 0) {
    return { isGSI16, rawWords: [] };
  }

  const rawWords = [];
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1] : content.length;
    const token = content.slice(start, end).trimEnd();
    if (token.length >= 7) {
      rawWords.push(token);
    }
  }

  return { isGSI16, rawWords };
}

/**
 * Parse a single GSI word token into structured metadata and decoded value.
 */
function parseGSIWord(token, isGSI16) {
  const wi = token.slice(0, 2);
  const info = token.slice(2, 6);
  let sign = token.slice(6, 7);
  let rawData = token.slice(7);

  // Handle rare malformed/unsigned numeric words like `88..00000001510`
  if (sign !== '+' && sign !== '-') {
    rawData = token.slice(6);
    sign = '+';
  }

  const isBlockWord = wi === '11' || wi === '41';
  const blockNumber = isBlockWord ? info : null;

  // Determine extended WI key (e.g., 331, 332, 573, 574)
  const extChar = info[0];
  const extWi = !isBlockWord && extChar !== '.' && GSI_WORD_DEFINITIONS[wi + extChar]
    ? wi + extChar
    : wi;

  const def = GSI_WORD_DEFINITIONS[extWi] || GSI_WORD_DEFINITIONS[wi] || {
    label: `WI ${extWi}`,
    shortLabel: `WI ${extWi}`,
    type: 'unknown',
  };

  const unitCode = !isBlockWord ? info[3] : '.';
  const unitInfo = GSI_UNIT_MAP[unitCode] || null;

  let formatted = rawData.trim();
  let numericValue = null;
  let unit = unitInfo ? unitInfo.unit : '';

  if (def.type === 'id') {
    formatted = trimLeadingZeros(rawData);
  } else if (def.type === 'code') {
    formatted = trimLeadingZeros(rawData);
  } else if (def.type === 'datetime') {
    formatted = formatDateTime(rawData);
    unit = '';
  } else if (def.type === 'constants') {
    // e.g., +0020+000 -> PPM: +20, Prism: +0 mm
    const m = (sign + rawData).match(/^([+-]\d{4})([+-]\d{3,})$/);
    if (m) {
      const ppm = parseInt(m[1], 10);
      const prism = parseInt(m[2], 10);
      formatted = `${ppm >= 0 ? '+' : ''}${ppm} ppm / ${prism >= 0 ? '+' : ''}${prism} mm`;
    } else {
      formatted = (sign === '-' ? '-' : '') + rawData.trim();
    }
    unit = '';
  } else if (def.type === 'text' || def.type === 'time') {
    const trimmed = rawData.trim();
    if (/^0+$/.test(trimmed)) {
      formatted = '0';
    } else if (/^\d+$/.test(trimmed) && wi !== '44' && wi !== '45') {
      formatted = trimLeadingZeros(trimmed);
    } else {
      formatted = trimmed;
    }
    unit = '';
  } else if (unitInfo) {
    if (unitInfo.kind === 'dms') {
      formatted = formatDMS(sign, rawData);
      numericValue = dmsToDecimal(sign, rawData);
    } else {
      const trimmedDigits = rawData.trim();
      if (/^\d+$/.test(trimmedDigits)) {
        const rawNum = parseInt(trimmedDigits, 10) * (sign === '-' ? -1 : 1);
        numericValue = rawNum / unitInfo.divisor;
        formatted = numericValue.toFixed(unitInfo.decimals);
      } else {
        formatted = (sign === '-' ? '-' : '') + trimmedDigits;
      }
    }
  } else {
    // Fallback numeric or text
    const trimmed = rawData.trim();
    if (/^\d+$/.test(trimmed)) {
      formatted = (sign === '-' ? '-' : '') + trimLeadingZeros(trimmed);
    } else {
      formatted = trimmed;
    }
  }

  return {
    raw: token,
    wi,
    extWi,
    info,
    blockNumber,
    sign,
    rawData,
    unitCode,
    unit,
    label: def.label,
    shortLabel: def.shortLabel,
    type: def.type,
    value: formatted,
    numericValue,
    isGSI16,
  };
}

/**
 * Parse an entire .GSI file string into structured records, columns, and summary metadata.
 */
function parseGSIFile(fileName, content) {
  const rawLines = content.split(/\r?\n/);
  const records = [];
  const columnMap = new Map(); // extWi -> { key, label, shortLabel, unit, order }
  let gsi16Lines = 0;
  let gsi8Lines = 0;

  const hasTotalStationWI = new Set();
  const hasLevelWI = new Set();
  const metadata = [];

  rawLines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    const { isGSI16, rawWords } = tokenizeGSILine(trimmed);
    if (rawWords.length === 0) return;

    if (isGSI16) gsi16Lines++;
    else gsi8Lines++;

    const words = rawWords.map((w) => parseGSIWord(w, isGSI16));
    const firstWord = words[0];
    const rowType = firstWord.wi === '41' ? 'header' : firstWord.wi === '11' ? 'measurement' : 'other';
    const blockNumber = firstWord.blockNumber ? parseInt(firstWord.blockNumber, 10) : idx + 1;

    const fields = {};
    words.forEach((w) => {
      // Track instrument hints
      if (['21', '22', '31', '81', '82', '84', '85', '87', '88'].includes(w.extWi)) {
        hasTotalStationWI.add(w.extWi);
      }
      if (['331', '332', '333', '573', '574'].includes(w.extWi)) {
        hasLevelWI.add(w.extWi);
      }

      // Register column if not yet seen
      if (!columnMap.has(w.extWi)) {
        columnMap.set(w.extWi, {
          key: w.extWi,
          label: w.label,
          shortLabel: w.shortLabel,
          unit: w.unit,
          type: w.type,
        });
      } else if (w.unit && !columnMap.get(w.extWi).unit) {
        columnMap.get(w.extWi).unit = w.unit;
      }

      fields[w.extWi] = w.value;
    });

    if (rowType === 'header') {
      metadata.push({
        lineNumber: idx + 1,
        blockNumber,
        words,
      });
    }

    records.push({
      lineNumber: idx + 1,
      blockNumber,
      rowType,
      isGSI16,
      rawLine: trimmed,
      words,
      fields,
    });
  });

  // Order columns logically for surveying workflows
  const preferredOrder = [
    '11', '41',
    '21', '22', '25',
    '31', '32',
    '331', '332', '333', '335', '336', '33',
    '573', '574', '571', '572', '57',
    '81', '82', '83',
    '84', '85', '86',
    '87', '88',
    '51', '58', '59', '52', '53',
    '71', '72', '73', '74', '75',
    '19', '18',
    '42', '43', '44', '45', '46', '47', '48', '49',
    '12', '13',
  ];

  const columns = Array.from(columnMap.values()).sort((a, b) => {
    const ia = preferredOrder.indexOf(a.key);
    const ib = preferredOrder.indexOf(b.key);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.key.localeCompare(b.key);
  });

  let instrumentCategory = 'General GSI';
  if (hasLevelWI.size > 0 && hasTotalStationWI.size === 0) {
    instrumentCategory = 'Digital Level';
  } else if (hasTotalStationWI.size > 0 && hasLevelWI.size === 0) {
    instrumentCategory = 'Total Station';
  } else if (hasLevelWI.size > 0 && hasTotalStationWI.size > 0) {
    instrumentCategory = 'Mixed (TS / Level)';
  }

  const formatVersion = gsi16Lines > 0 && gsi8Lines > 0
    ? 'Mixed GSI-8/16'
    : gsi16Lines > 0
      ? 'GSI-16'
      : 'GSI-8';

  const measurementCount = records.filter((r) => r.rowType === 'measurement').length;
  const headerCount = records.filter((r) => r.rowType === 'header').length;
  const equipment = detectEquipment(records, instrumentCategory);

  return {
    fileName,
    formatVersion,
    instrumentCategory,
    equipment,
    totalRecords: records.length,
    measurementCount,
    headerCount,
    columns,
    records,
    metadata,
    isModified: false,
    originalContent: content,
  };
}

/**
 * Detect Leica equipment / instrument model from GSI records.
 * Checks WI 13 (Instrument Type), WI 47 (common TS header field e.g. TS10 3"),
 * and known Leica model patterns across header metadata words.
 */
function detectEquipment(records, instrumentCategory) {
  const leicaModelRegex = /\b(TS\d+[^,]*|TC[RP]?\d+[^,]*|TM\d+[^,]*|MS\d+[^,]*|LS\d+[^,]*|DNA\d+[^,]*|NA\d+[^,]*|SPRINTER[^,]*|FLEXLINE[^,]*|NOVA[^,]*|BUILDER[^,]*|TPS\d+[^,]*)\b/i;

  // 1. Direct WI 13 (Instrument Type)
  for (const rec of records) {
    for (const w of rec.words) {
      if (w.wi === '13' && w.value && w.value !== '0') {
        return { name: w.value.trim(), source: 'WI 13' };
      }
    }
  }

  // 2. Scan header blocks (WI 41..49) for known Leica model names (e.g., WI 47 = TS10 3")
  for (const rec of records) {
    if (rec.rowType === 'header') {
      for (const w of rec.words) {
        if (/^4[2-9]$/.test(w.wi) && w.rawData) {
          const match = w.rawData.trim().match(leicaModelRegex);
          if (match) {
            return { name: w.rawData.trim(), source: `WI ${w.wi}` };
          }
        }
      }
    }
  }

  // 3. Fallback: check WI 47 in header block if non-zero text
  for (const rec of records) {
    if (rec.rowType === 'header') {
      const w47 = rec.words.find((w) => w.wi === '47');
      if (w47 && w47.value && w47.value !== '0' && /[A-Za-z]/.test(w47.value)) {
        return { name: w47.value.trim(), source: 'WI 47' };
      }
    }
  }

  // 4. Fallback to inferred category
  if (instrumentCategory === 'Digital Level') {
    return { name: 'Digital Level (Model not in file)', source: 'Inferred' };
  }
  if (instrumentCategory === 'Total Station') {
    return { name: 'Total Station (Model not in file)', source: 'Inferred' };
  }
  return { name: 'Not specified in file', source: 'None' };
}

/**
 * Encode a human-readable edited value back into a valid Leica GSI word token.
 */
function encodeGSIWord(word, newValue) {
  const valStr = String(newValue ?? '').trim();
  const dataLen = word.isGSI16 ? 16 : Math.max(8, word.rawData.length);
  const prefix = `${word.wi}${word.info}`;

  if (word.type === 'id' || word.type === 'code') {
    if (/^\?/.test(valStr)) {
      return `${prefix}+${valStr.padEnd(dataLen, '.')}`;
    }
    const padded = valStr.length >= dataLen ? valStr : valStr.padStart(dataLen, '0');
    return `${prefix}+${padded}`;
  }

  if (word.type === 'datetime') {
    const m = valStr.match(/^(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/);
    if (m) {
      return `${prefix}+${m[1]}${m[2]}${m[3]}${m[4]}`;
    }
    const digits = valStr.replace(/\D/g, '');
    return `${prefix}+${digits.padStart(dataLen, '0')}`;
  }

  if (word.type === 'constants') {
    const m = valStr.match(/([+-]?\d+)\s*ppm\s*\/\s*([+-]?\d+)\s*mm/i);
    if (m) {
      const ppmNum = parseInt(m[1], 10);
      const prismNum = parseInt(m[2], 10);
      const ppmSign = ppmNum < 0 ? '-' : '+';
      const prismSign = prismNum < 0 ? '-' : '+';
      const ppmStr = String(Math.abs(ppmNum)).padStart(4, '0');
      const prismStr = String(Math.abs(prismNum)).padStart(3, '0');
      return `${prefix}${ppmSign}${ppmStr}${prismSign}${prismStr}`;
    }
    const sign = valStr.startsWith('-') ? '-' : '+';
    const body = valStr.replace(/^[+-]/, '');
    return `${prefix}${sign}${body.padStart(dataLen, '0')}`;
  }

  const unitInfo = GSI_UNIT_MAP[word.unitCode];
  if (unitInfo) {
    if (unitInfo.kind === 'dms') {
      // Parse DMS like 2°19'23.0" or 002 19 23.0 or decimal degrees
      const dmsMatch = valStr.match(/^([+-]?)\s*(\d+)[°\s:-]+(\d+)['\s:-]+(\d+)(?:\.(\d+))?"?$/);
      if (dmsMatch) {
        const sign = dmsMatch[1] === '-' ? '-' : '+';
        const deg = String(parseInt(dmsMatch[2], 10)).padStart(3, '0');
        const min = String(parseInt(dmsMatch[3], 10)).padStart(2, '0');
        const secInt = String(parseInt(dmsMatch[4], 10)).padStart(2, '0');
        const fracLen = Math.max(1, dataLen - 7);
        const secFrac = (dmsMatch[5] || '0').padEnd(fracLen, '0').slice(0, fracLen);
        return `${prefix}${sign}${deg}${min}${secInt}${secFrac}`;
      }
      const num = parseFloat(valStr);
      if (!Number.isNaN(num)) {
        const sign = num < 0 ? '-' : '+';
        const abs = Math.abs(num);
        const fracLen = Math.max(1, dataLen - 7);
        const scale = Math.pow(10, fracLen);
        let totalUnits = Math.round(abs * 3600 * scale);
        const secFrac = totalUnits % scale;
        totalUnits = Math.floor(totalUnits / scale);
        const secInt = totalUnits % 60;
        totalUnits = Math.floor(totalUnits / 60);
        const min = totalUnits % 60;
        const deg = Math.floor(totalUnits / 60);
        return `${prefix}${sign}${String(deg).padStart(3, '0')}${String(min).padStart(2, '0')}${String(secInt).padStart(2, '0')}${String(secFrac).padStart(fracLen, '0')}`;
      }
    } else {
      const num = parseFloat(valStr);
      if (!Number.isNaN(num)) {
        const sign = num < 0 ? '-' : '+';
        const scaled = Math.round(Math.abs(num) * unitInfo.divisor);
        const padded = String(scaled).padStart(dataLen, '0');
        return `${prefix}${sign}${padded}`;
      }
    }
  }

  // Text / fallback
  if (/^\d+$/.test(valStr) && /^\d+$/.test(word.rawData.trim())) {
    return `${prefix}+${valStr.padStart(dataLen, '0')}`;
  }
  const paddedText = valStr.length >= dataLen ? valStr : valStr.padEnd(dataLen, ' ');
  return `${prefix}+${paddedText}`;
}

/**
 * Create a synthetic GSI word template when a user adds a value to a previously empty column.
 */
function createWordTemplate(parsed, record, extWi) {
  // Look for an existing word with the same extWi in the file to inherit its info & unitCode
  for (const r of parsed.records) {
    const existing = r.words.find((w) => w.extWi === extWi);
    if (existing) {
      return {
        ...existing,
        raw: '',
        rawData: '0'.repeat(record.isGSI16 ? 16 : 8),
        isGSI16: record.isGSI16,
      };
    }
  }
  const wi = extWi.slice(0, 2);
  const extChar = extWi.length > 2 ? extWi[2] : '.';
  const def = GSI_WORD_DEFINITIONS[extWi] || GSI_WORD_DEFINITIONS[wi] || {
    label: `WI ${extWi}`,
    shortLabel: `WI ${extWi}`,
    type: 'text',
  };
  const unitCode = def.type === 'distance' || def.type === 'coord' ? '0' : def.type === 'angle' ? '4' : '.';
  const info = `${extChar}..${unitCode}`;
  return {
    raw: '',
    wi,
    extWi,
    info,
    blockNumber: null,
    sign: '+',
    rawData: '0'.repeat(record.isGSI16 ? 16 : 8),
    unitCode,
    unit: GSI_UNIT_MAP[unitCode]?.unit || '',
    label: def.label,
    shortLabel: def.shortLabel,
    type: def.type,
    value: '',
    numericValue: null,
    isGSI16: record.isGSI16,
  };
}

/**
 * Rebuild a record's rawLine string from its words array.
 */
function rebuildRecordRawLine(record) {
  const prefix = record.isGSI16 ? '*' : '';
  return prefix + record.words.map((w) => w.raw).join(' ') + ' ';
}

/**
 * Update a single cell (record, extWi, newValue) in-place on a parsed GSI object,
 * syncing both the decoded field and the underlying GSI word & rawLine.
 */
function updateGSICell(parsed, record, extWi, newValue) {
  const trimmedNew = String(newValue ?? '').trim();
  const currentVal = record.fields[extWi] !== undefined ? String(record.fields[extWi]).trim() : '';
  if (trimmedNew === currentVal) return false;

  const wordIdx = record.words.findIndex((w) => w.extWi === extWi);

  if (trimmedNew === '') {
    // Clearing a non-block word removes it from the GSI line
    if (wordIdx !== -1 && record.words[wordIdx].wi !== '11' && record.words[wordIdx].wi !== '41') {
      record.words.splice(wordIdx, 1);
      delete record.fields[extWi];
      record.rawLine = rebuildRecordRawLine(record);
      record.modified = true;
      parsed.isModified = true;
      return true;
    }
    return false;
  }

  if (wordIdx !== -1) {
    const oldWord = record.words[wordIdx];
    const encodedRaw = encodeGSIWord(oldWord, trimmedNew);
    const reparsed = parseGSIWord(encodedRaw, record.isGSI16);
    reparsed.modified = true;
    record.words[wordIdx] = reparsed;
    record.fields[extWi] = reparsed.value;
  } else {
    const template = createWordTemplate(parsed, record, extWi);
    const encodedRaw = encodeGSIWord(template, trimmedNew);
    const reparsed = parseGSIWord(encodedRaw, record.isGSI16);
    reparsed.modified = true;
    record.words.push(reparsed);
    record.fields[extWi] = reparsed.value;
  }

  record.rawLine = rebuildRecordRawLine(record);
  record.modified = true;
  parsed.isModified = true;
  parsed.equipment = detectEquipment(parsed.records, parsed.instrumentCategory);
  return true;
}

/**
 * Serialize a parsed (possibly modified) GSI object back into a valid .GSI file string.
 */
function serializeGSIFile(parsed) {
  return parsed.records.map((r) => r.rawLine).join('\r\n') + '\r\n';
}

/**
 * Parse RFC 4180 CSV text into a 2D array of strings.
 */
function parseCSVText(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/**
 * Parse TXT text (tab, semicolon, or aligned fixed-width) into a 2D array of strings.
 */
function parseTXTText(text, txtDelimiter) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return [];

  if (txtDelimiter === 'semicolon') {
    return lines.map((l) => l.split(';'));
  }

  if (txtDelimiter === 'aligned') {
    // Line 0 is header, Line 1 is separator (e.g. "-----  --------  ...")
    if (lines.length >= 2 && /^[-\s]+$/.test(lines[1])) {
      const sepLine = lines[1];
      const spans = [];
      const regex = /-+/g;
      let m;
      while ((m = regex.exec(sepLine)) !== null) {
        spans.push({ start: m.index, end: m.index + m[0].length });
      }
      const sliceRow = (line) =>
        spans.map((sp, idx) => {
          const end = idx + 1 < spans.length ? spans[idx + 1].start : line.length;
          return line.slice(sp.start, end).trim();
        });
      return [sliceRow(lines[0]), ...lines.slice(2).map(sliceRow)];
    }
    return lines.map((l) => l.trim().split(/\s{2,}/));
  }

  // Default: tab-delimited
  return lines.map((l) => l.split('\t'));
}

/**
 * Apply edited CSV or TXT text back to the parsed GSI object.
 * Matches rows by Block number (if present) or row index, and updates modified GSI words.
 */
function applyEditedTableText(parsed, text, options = {}) {
  const { format = 'csv', txtDelimiter = 'tab', rowFilter = 'all' } = options;
  const grid = format === 'csv' ? parseCSVText(text) : parseTXTText(text, txtDelimiter);
  if (grid.length < 2) {
    return { updatedCells: 0, updatedRows: 0, error: 'Editor text must contain a header row and at least one data row.' };
  }

  const headers = grid[0].map((h) => h.trim());
  const dataRows = grid.slice(1);

  // Map header string -> extWi
  const headerToExtWi = new Map();
  parsed.columns.forEach((col) => {
    headerToExtWi.set(getColumnHeader(col).toLowerCase(), col.key);
    headerToExtWi.set(col.shortLabel.toLowerCase(), col.key);
    headerToExtWi.set(col.label.toLowerCase(), col.key);
    headerToExtWi.set(`wi ${col.key}`.toLowerCase(), col.key);
  });

  const blockColIdx = headers.findIndex((h) => h.toLowerCase() === 'block');
  const colMapping = headers.map((h) => headerToExtWi.get(h.toLowerCase()) || null);

  const visibleRecords = parsed.records.filter((r) =>
    rowFilter === 'all' ? true : r.rowType === rowFilter
  );

  let updatedCells = 0;
  let updatedRows = 0;

  dataRows.forEach((rowCells, rowIdx) => {
    let targetRecord = null;
    if (blockColIdx !== -1 && rowCells[blockColIdx] !== undefined) {
      const blk = parseInt(rowCells[blockColIdx].trim(), 10);
      if (!Number.isNaN(blk)) {
        if (visibleRecords[rowIdx] && visibleRecords[rowIdx].blockNumber === blk) {
          targetRecord = visibleRecords[rowIdx];
        } else {
          targetRecord = parsed.records.find((r) => r.blockNumber === blk);
        }
      }
    }
    if (!targetRecord && rowIdx < visibleRecords.length) {
      targetRecord = visibleRecords[rowIdx];
    }
    if (!targetRecord) return;

    let rowChanged = false;
    colMapping.forEach((extWi, colIdx) => {
      if (!extWi) return;
      const cellVal = rowCells[colIdx] !== undefined ? rowCells[colIdx] : '';
      if (updateGSICell(parsed, targetRecord, extWi, cellVal)) {
        updatedCells++;
        rowChanged = true;
      }
    });
    if (rowChanged) updatedRows++;
  });

  return { updatedCells, updatedRows, error: null };
}

/**
 * Escape a field for RFC 4180 CSV output.
 */
function escapeCSVField(value) {
  const str = value == null ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Build header label including unit if present.
 */
function getColumnHeader(col) {
  return col.unit ? `${col.shortLabel} (${col.unit})` : col.shortLabel;
}

/**
 * Export parsed GSI data to CSV or TXT string.
 * @param {object} parsed - Result from parseGSIFile
 * @param {object} options - { format: 'csv' | 'txt', txtDelimiter: 'tab' | 'aligned' | 'semicolon', includeHeaders: boolean, rowFilter: 'all' | 'measurement' | 'header', includeSourceFile: boolean }
 */
function exportGSIData(parsed, options = {}) {
  const {
    format = 'csv',
    txtDelimiter = 'tab',
    includeMetaCols = true,
    rowFilter = 'all',
    includeSourceFile = false,
  } = options;

  const filteredRecords = parsed.records.filter((r) => {
    if (rowFilter === 'all') return true;
    return r.rowType === rowFilter;
  });

  // Only include columns that have at least one non-empty value in the filtered records
  const activeColumns = parsed.columns.filter((col) =>
    filteredRecords.some((r) => r.fields[col.key] !== undefined && r.fields[col.key] !== '')
  );

  const headers = [];
  if (includeSourceFile) headers.push('Source File');
  if (includeMetaCols) {
    headers.push('Block', 'Row Type');
  }
  activeColumns.forEach((col) => headers.push(getColumnHeader(col)));

  const rows = filteredRecords.map((r) => {
    const row = [];
    if (includeSourceFile) row.push(parsed.fileName);
    if (includeMetaCols) {
      row.push(String(r.blockNumber), r.rowType);
    }
    activeColumns.forEach((col) => {
      row.push(r.fields[col.key] !== undefined ? r.fields[col.key] : '');
    });
    return row;
  });

  if (format === 'csv') {
    const lines = [
      headers.map(escapeCSVField).join(','),
      ...rows.map((row) => row.map(escapeCSVField).join(',')),
    ];
    return lines.join('\r\n');
  }

  // TXT formats
  if (txtDelimiter === 'semicolon') {
    const lines = [
      headers.join(';'),
      ...rows.map((row) => row.join(';')),
    ];
    return lines.join('\r\n');
  }

  if (txtDelimiter === 'aligned') {
    const widths = headers.map((h, colIdx) => {
      let maxLen = h.length;
      rows.forEach((row) => {
        if (row[colIdx].length > maxLen) maxLen = row[colIdx].length;
      });
      return maxLen + 2;
    });

    const formatRow = (row) =>
      row.map((cell, i) => cell.padEnd(widths[i], ' ')).join('').trimEnd();

    const separator = widths.map((w) => '-'.repeat(w - 2) + '  ').join('').trimEnd();
    return [formatRow(headers), separator, ...rows.map(formatRow)].join('\r\n');
  }

  // Default TXT: tab-delimited
  const lines = [
    headers.join('\t'),
    ...rows.map((row) => row.join('\t')),
  ];
  return lines.join('\r\n');
}

/**
 * Combine multiple parsed GSI files into a single CSV or TXT export.
 */
function exportCombinedGSIData(parsedFiles, options = {}) {
  const allColumnsMap = new Map();
  const allRecords = [];

  parsedFiles.forEach((pf) => {
    pf.columns.forEach((col) => {
      if (!allColumnsMap.has(col.key)) {
        allColumnsMap.set(col.key, { ...col });
      }
    });
    pf.records.forEach((rec) => {
      allRecords.push({
        ...rec,
        _sourceFile: pf.fileName,
      });
    });
  });

  const combined = {
    fileName: 'combined',
    columns: Array.from(allColumnsMap.values()),
    records: allRecords,
  };

  // Custom row builder with per-record source file
  const {
    format = 'csv',
    txtDelimiter = 'tab',
    includeMetaCols = true,
    rowFilter = 'all',
  } = options;

  const filteredRecords = combined.records.filter((r) =>
    rowFilter === 'all' ? true : r.rowType === rowFilter
  );

  const activeColumns = combined.columns.filter((col) =>
    filteredRecords.some((r) => r.fields[col.key] !== undefined && r.fields[col.key] !== '')
  );

  const headers = ['Source File'];
  if (includeMetaCols) headers.push('Block', 'Row Type');
  activeColumns.forEach((col) => headers.push(getColumnHeader(col)));

  const rows = filteredRecords.map((r) => {
    const row = [r._sourceFile];
    if (includeMetaCols) row.push(String(r.blockNumber), r.rowType);
    activeColumns.forEach((col) => {
      row.push(r.fields[col.key] !== undefined ? r.fields[col.key] : '');
    });
    return row;
  });

  if (format === 'csv') {
    return [
      headers.map(escapeCSVField).join(','),
      ...rows.map((row) => row.map(escapeCSVField).join(',')),
    ].join('\r\n');
  }

  if (txtDelimiter === 'semicolon') {
    return [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
  }

  if (txtDelimiter === 'aligned') {
    const widths = headers.map((h, colIdx) => {
      let maxLen = h.length;
      rows.forEach((row) => {
        if (row[colIdx].length > maxLen) maxLen = row[colIdx].length;
      });
      return maxLen + 2;
    });
    const formatRow = (row) =>
      row.map((cell, i) => cell.padEnd(widths[i], ' ')).join('').trimEnd();
    const separator = widths.map((w) => '-'.repeat(w - 2) + '  ').join('').trimEnd();
    return [formatRow(headers), separator, ...rows.map(formatRow)].join('\r\n');
  }

  return [headers.join('\t'), ...rows.map((r) => r.join('\t'))].join('\r\n');
}

// Export for Node.js testing while also attaching to window in browser
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    GSI_WORD_DEFINITIONS,
    GSI_UNIT_MAP,
    tokenizeGSILine,
    parseGSIWord,
    parseGSIFile,
    detectEquipment,
    encodeGSIWord,
    updateGSICell,
    serializeGSIFile,
    applyEditedTableText,
    exportGSIData,
    exportCombinedGSIData,
  };
}
