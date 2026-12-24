import { renderRelief } from './relief.mjs';
import { parseCsv, encodeCsv } from './csv.mjs';
import { analyze } from './analysis.mjs';

const form = document.querySelector('form');
const file = document.querySelector('#file');
const country = document.querySelector('#country');
const output = document.querySelector('output');
const table = document.querySelector('table');
const download = document.querySelector('#download');
const receipt = document.querySelector('#receipt');
const sourceReference = document.querySelector('#source-reference');
const sourceDate = document.querySelector('#source-date');
const cellSize = document.querySelector('#cell-size');
const coordinateSystem = document.querySelector('#coordinate-system');
const project = document.body.dataset.project;
let result;
let trace;
let revision = 0;

function reset() {
    revision += 1;
    result = undefined;
    trace = undefined;
    receipt.disabled = true;
    table.hidden = true;
    document.querySelector('canvas').hidden = true;
    download.disabled = true;
}

form.addEventListener('input', () => {
    reset();
    output.textContent = 'Analiza el archivo para actualizar los resultados.';
});

form.addEventListener('submit', async event => {
    event.preventDefault();
    reset();
    const request = revision;
    const selected = file.files[0];
    try {
        if (!selected) throw new Error('Selecciona un archivo CSV.');
        const inputBytes = await selected.arrayBuffer();
        const content = new TextDecoder('utf-8', { fatal: true }).decode(inputBytes);
        if (request !== revision) return;
        const columns = document.body.dataset.columns.split(',');
        const inputRows = parseCsv(content, columns);
        const ox=document.getElementById('origin-x'),oy=document.getElementById('origin-y');
        if(Boolean(ox.value)!==Boolean(oy.value))throw Error('Completa ambos valores del origen fijo');
        const anchor=ox.value?[ox.valueAsNumber,oy.valueAsNumber]:null;
        if(anchor&&!coordinateSystem.value.trim())throw Error('Indica el sistema de coordenadas proyectado común');
        result = analyze(inputRows, cellSize.value ? cellSize.valueAsNumber : undefined,anchor);
        trace = {
            version: 1,
            proyecto: project,
            país: country.value,
            fuente_declarada: sourceReference.value.trim() || null,
            fecha_declarada: sourceDate.value || null,
            sistema_coordenadas_declarado: coordinateSystem.value.trim() || null,
            lado_celda_m: result.cellSize,
            origen_cuadricula_m: result.gridOrigin,
            analizado_utc: new Date().toISOString(),
            archivo_entrada: selected.name,
            registros_entrada: inputRows.length,
            registros_salida: result.rows.length,
        };
        table.tHead.replaceChildren();
        table.tBodies[0].replaceChildren();
        const header = table.tHead.insertRow();
        for (const title of result.columns) {
            const cell = document.createElement('th');
            cell.scope = 'col';
            cell.textContent = title;
            header.append(cell);
        }
        for (const values of result.rows) {
            const row = table.tBodies[0].insertRow();
            for (const value of values) {
                row.insertCell().textContent = typeof value === 'number' ?
                    value.toLocaleString('es', { maximumFractionDigits: 4 }) : value;
            }
        }
        output.textContent = [country.value, result.summary,
            ''].filter(Boolean).join(' · ');
        renderRelief(document.querySelector('canvas'), result.rows);
        table.hidden = false;
        download.disabled = false;
        if (globalThis.crypto?.subtle) {
            void attachHashes(inputBytes, request);
        }
    } catch (error) {
        if (request === revision) output.textContent = error.message;
    }
});

function resultCsv() {
    const rows = [['país', ...result.columns], ...result.rows.map(row => [country.value, ...row])];
    return encodeCsv(rows);
}

async function sha256(bytes) {
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function attachHashes(input, request) {
    const data = trace;
    const bytes = new TextEncoder().encode(resultCsv());
    try {
        const [inputHash, resultHash] = await Promise.all([sha256(input), sha256(bytes)]);
        if (revision !== request) return;
        Object.assign(data, { sha256_entrada: inputHash, sha256_resultados: resultHash });
        receipt.disabled = false;
    } catch {
        if (revision === request) output.textContent += ' · Huellas SHA-256 no disponibles.';
    }
}

function save(content, type, filename) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

download.addEventListener('click', () => {
    if (result) save(resultCsv(), 'text/csv;charset=utf-8', 'DeltaX-' + project + '.csv');
});
receipt.addEventListener('click', () => {
    if (!trace?.sha256_resultados) return;
    save(JSON.stringify(trace, null, 2) + '\n', 'application/json', 'DeltaX-' + project + '-trazabilidad.json');
});
