/**
 * Table Styler — Google Workspace Add-on for Docs.
 * Applies consistent table styling across a document.
 *
 * Entry points:
 *   - onHomepage(e)         — CardService homepage trigger (declared in manifest)
 *   - handleOpenSidebar(e)  — card button action; opens the HTML sidebar
 *
 * Server-side functions exposed to the sidebar via google.script.run:
 *   - getDocumentState()
 *   - applyStyle(payload)
 *   - savePreset(name, config)
 *   - deletePreset(name)
 *   - listPresets()
 */

/** Built-in default style. Used as the seed for the sidebar form. */
const DEFAULT_STYLE = Object.freeze({
  // Borders (lines)
  borderWidth: 1,
  borderColor: '#cccccc',
  // Heading row (row 0) — treat as a special "header" if hasHeading is true
  hasHeading: true,
  headingFontFamily: 'Arial',
  headingFontSize: 11,
  headingFontColor: '#ffffff',
  headingBackground: '#4a5568',
  headingBold: true,
  headingAlignment: 'CENTER',
  // Content cells
  contentFontFamily: 'Arial',
  contentFontSize: 10,
  contentFontColor: '#212121',
  contentBackground: '#ffffff',
  contentBold: false,
  contentAlignment: 'LEFT',
  // Zebra striping (applies to data rows only — heading is unaffected)
  zebraEnabled: false,
  zebraEvenColor: '#ffffff',
  zebraOddColor: '#f3f4f6'
});

// ---------------------------------------------------------------------------
// Workspace Add-on entry points
// ---------------------------------------------------------------------------

/**
 * Homepage trigger. Returns the card shown in the right-hand add-on panel
 * whenever the user opens the add-on in a Google Doc.
 */
function onHomepage(e) {
  return buildHomepageCard_();
}

/** Action handler: opens the HTML sidebar in the host Doc. */
function handleOpenSidebar(e) {
  showSidebar();
  // No ActionResponse is needed — the sidebar appears as a side effect.
}

/** Builds the homepage card. */
function buildHomepageCard_() {
  const section = CardService.newCardSection()
    .addWidget(
      CardService.newTextParagraph().setText(
        'Apply consistent line, fill, and font styles to tables in this document.'
      )
    )
    .addWidget(
      CardService.newTextParagraph().setText(
        '<i>Place your cursor inside a table before applying, or use ' +
        '“Apply to all tables” in the sidebar.</i>'
      )
    )
    .addWidget(
      CardService.newTextButton()
        .setText('Open Table Styler')
        .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
        .setOnClickAction(
          CardService.newAction().setFunctionName('handleOpenSidebar')
        )
    );

  return CardService.newCardBuilder()
    .setHeader(
      CardService.newCardHeader()
        .setTitle('Table Styler')
        .setSubtitle('Consistent table styling')
    )
    .addSection(section)
    .build();
}

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------

/** Opens the HTML sidebar. Called from the homepage card action. */
function showSidebar() {
  const html = HtmlService.createTemplateFromFile('Sidebar')
    .evaluate()
    .setTitle('Table Styler');
  DocumentApp.getUi().showSidebar(html);
}

/** Allows Sidebar.html to <?!= include('Stylesheet') ?> partials. */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// ---------------------------------------------------------------------------
// API exposed to the sidebar
// ---------------------------------------------------------------------------

/**
 * Returns metadata used by the sidebar to render its initial state:
 * table count, whether the cursor is inside a table, the default style,
 * and the user's saved presets.
 */
function getDocumentState() {
  const doc = DocumentApp.getActiveDocument();
  const tables = doc.getBody().getTables();
  return {
    tableCount: tables.length,
    cursorInTable: findTableAtCursor_() !== null,
    defaultStyle: DEFAULT_STYLE,
    presets: listPresets()
  };
}

/**
 * Apply a style configuration.
 * @param {{config: object, scope: 'current'|'all'}} payload
 * @returns {{applied: number}}
 */
function applyStyle(payload) {
  payload = payload || {};
  const cfg = Object.assign({}, DEFAULT_STYLE, payload.config || {});
  const scope = payload.scope === 'all' ? 'all' : 'current';

  const doc = DocumentApp.getActiveDocument();
  const tables = doc.getBody().getTables();

  let targets = [];
  if (scope === 'all') {
    targets = tables;
  } else {
    const t = findTableAtCursor_();
    if (t) targets = [t];
  }

  if (targets.length === 0) {
    throw new Error(
      scope === 'all'
        ? 'This document does not contain any tables.'
        : 'Place your cursor inside a table, or choose "Apply to all tables".'
    );
  }

  targets.forEach(function (t) { styleTable_(t, cfg); });
  return { applied: targets.length };
}

/** Save a named preset to the user's properties. */
function savePreset(name, config) {
  name = (name || '').trim();
  if (!name) throw new Error('Preset name is required.');
  if (name.length > 60) throw new Error('Preset name is too long.');
  const props = PropertiesService.getUserProperties();
  const all = JSON.parse(props.getProperty('presets') || '{}');
  all[name] = config || {};
  props.setProperty('presets', JSON.stringify(all));
  return all;
}

/** Delete a named preset. */
function deletePreset(name) {
  const props = PropertiesService.getUserProperties();
  const all = JSON.parse(props.getProperty('presets') || '{}');
  delete all[name];
  props.setProperty('presets', JSON.stringify(all));
  return all;
}

/** List all saved presets for the current user. */
function listPresets() {
  const props = PropertiesService.getUserProperties();
  return JSON.parse(props.getProperty('presets') || '{}');
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

/** Apply the full style to one table. */
function styleTable_(table, cfg) {
  // Borders: Apps Script only exposes uniform border width + color at table level.
  if (cfg.borderWidth != null && !isNaN(Number(cfg.borderWidth))) {
    table.setBorderWidth(Number(cfg.borderWidth));
  }
  if (cfg.borderColor) {
    table.setBorderColor(cfg.borderColor);
  }

  const numRows = table.getNumRows();
  for (let r = 0; r < numRows; r++) {
    const row = table.getRow(r);
    const isHeading = (r === 0 && !!cfg.hasHeading);

    // Index within data rows (i.e. excluding the heading if present)
    const dataIdx = cfg.hasHeading ? (r - 1) : r;
    const isOddDataRow = dataIdx >= 0 && (dataIdx % 2 === 1);

    let bg;
    if (isHeading) {
      bg = cfg.headingBackground;
    } else if (cfg.zebraEnabled) {
      bg = isOddDataRow ? cfg.zebraOddColor : cfg.zebraEvenColor;
    } else {
      bg = cfg.contentBackground;
    }

    const numCells = row.getNumCells();
    for (let c = 0; c < numCells; c++) {
      const cell = row.getCell(c);
      if (bg) cell.setBackgroundColor(bg);
      applyTextStyle_(cell, cfg, isHeading);
    }
  }
}

/** Apply font family/size/colour/bold/alignment to all text inside a cell. */
function applyTextStyle_(cell, cfg, isHeading) {
  // Text-level attributes (apply to both paragraph and text ranges).
  const textAttrs = {};
  // Paragraph-only attributes (apply only when setting on the paragraph element).
  const paraOnly = {};

  if (isHeading) {
    if (cfg.headingFontFamily) textAttrs[DocumentApp.Attribute.FONT_FAMILY] = cfg.headingFontFamily;
    if (cfg.headingFontSize) textAttrs[DocumentApp.Attribute.FONT_SIZE] = Number(cfg.headingFontSize);
    if (cfg.headingFontColor) textAttrs[DocumentApp.Attribute.FOREGROUND_COLOR] = cfg.headingFontColor;
    if (cfg.headingBold != null) textAttrs[DocumentApp.Attribute.BOLD] = !!cfg.headingBold;
    if (cfg.headingAlignment && DocumentApp.HorizontalAlignment[cfg.headingAlignment]) {
      paraOnly[DocumentApp.Attribute.HORIZONTAL_ALIGNMENT] =
        DocumentApp.HorizontalAlignment[cfg.headingAlignment];
    }
  } else {
    if (cfg.contentFontFamily) textAttrs[DocumentApp.Attribute.FONT_FAMILY] = cfg.contentFontFamily;
    if (cfg.contentFontSize) textAttrs[DocumentApp.Attribute.FONT_SIZE] = Number(cfg.contentFontSize);
    if (cfg.contentFontColor) textAttrs[DocumentApp.Attribute.FOREGROUND_COLOR] = cfg.contentFontColor;
    if (cfg.contentBold != null) textAttrs[DocumentApp.Attribute.BOLD] = !!cfg.contentBold;
    if (cfg.contentAlignment && DocumentApp.HorizontalAlignment[cfg.contentAlignment]) {
      paraOnly[DocumentApp.Attribute.HORIZONTAL_ALIGNMENT] =
        DocumentApp.HorizontalAlignment[cfg.contentAlignment];
    }
  }

  const paraAttrs = Object.assign({}, textAttrs, paraOnly);

  // Walk paragraphs/list-items inside the cell and apply attrs both at
  // paragraph level (so empty paragraphs adopt the font and alignment) and
  // across each text range (so existing content updates too).
  const total = cell.getNumChildren();
  for (let i = 0; i < total; i++) {
    const child = cell.getChild(i);
    const type = child.getType();
    if (type === DocumentApp.ElementType.PARAGRAPH ||
        type === DocumentApp.ElementType.LIST_ITEM) {
      try { child.setAttributes(paraAttrs); } catch (_) { /* ignore */ }
      const text = child.editAsText();
      const len = text.getText().length;
      if (len > 0) {
        text.setAttributes(0, len - 1, textAttrs);
      }
    }
  }
}

/** Find the Table element containing the cursor or selection, or null. */
function findTableAtCursor_() {
  const doc = DocumentApp.getActiveDocument();
  const cursor = doc.getCursor();
  const selection = doc.getSelection();

  let element = null;
  if (cursor) {
    element = cursor.getElement();
  } else if (selection) {
    const ranges = selection.getRangeElements();
    if (ranges.length > 0) element = ranges[0].getElement();
  }

  while (element) {
    if (element.getType() === DocumentApp.ElementType.TABLE) {
      return element.asTable();
    }
    element = element.getParent();
  }
  return null;
}
