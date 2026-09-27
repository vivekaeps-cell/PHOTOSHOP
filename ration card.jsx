/* ==========================================================
RATION CARD AUTO PRINT – SMART CONDITIONAL VERTICAL ALIGNMENT
========================================================= */

var cardWidthMM = 85.6;
var cardHeightMM = 54;
var dpi = 300;
var strokePX = 3;
var topMarginMM = 5;   // 5mm from top (matches Ayushman script rules)
var useCMYK = false;

/* ================= INTERNAL ================= */

function mmToPx(mm){ return (mm/25.4)*dpi; }

var files = File.openDialog("Select PDF files", "*.pdf", true);
if(files == null) throw new Error("No files selected.");

var cardW = Math.round(mmToPx(cardWidthMM));
var cardH = Math.round(mmToPx(cardHeightMM));
var topMargin = Math.round(mmToPx(topMarginMM));

var a4W = Math.round(mmToPx(210));
var a4H = Math.round(mmToPx(297));

var mode = useCMYK ? NewDocumentMode.CMYK : NewDocumentMode.RGB;

var printDoc = app.documents.add(
    UnitValue(a4W,"px"),
    UnitValue(a4H,"px"),
    dpi,
    "Ration_Card_Perfect_A4",
    mode,
    DocumentFill.WHITE
);

app.activeDocument = printDoc;

var pairW = cardW * 2; 
var pairH = cardH;

var maxRows = 5;
var totalPairs = Math.min(files.length, maxRows);
var rowsUsed = totalPairs;

// Calculate exact dimensions with a 1px overlap adjustment for rows
var totalGridWidth = pairW;
var totalGridHeight = (rowsUsed * pairH) - (rowsUsed - 1); 

// Horizontal is ALWAYS centered to look clean
var startX = Math.round((a4W - totalGridWidth) / 2);

// FIX: SMART CONDITIONAL VERTICAL ALIGNMENT
var startY;
if (rowsUsed == 5) {
    // Center vertically ONLY if full sheet (5 cards) is utilized
    startY = Math.round((a4H - totalGridHeight) / 2);
} else {
    // If 1, 2, 3, or 4 cards, push directly to top with a clean 5mm margin to save paper!
    startY = topMargin;
}

var currentX = startX;
var currentY = startY;

var black = new SolidColor();
black.rgb.red = 0; black.rgb.green = 0; black.rgb.blue = 0;

function prepareDoc(doc){
    app.activeDocument = doc;
    
    // Auto-trim transparent white margins from original PDF source
    doc.trim(TrimType.TRANSPARENT, true, true, true, true);
    
    // Fill background solid white
    var whiteBGLayer = doc.artLayers.add();
    whiteBGLayer.move(doc.layers[doc.layers.length-1], ElementPlacement.PLACEAFTER);
    
    doc.selection.selectAll();
    var whiteColor = new SolidColor();
    whiteColor.rgb.red = 255; whiteColor.rgb.green = 255; whiteColor.rgb.blue = 255;
    doc.selection.fill(whiteColor);
    doc.selection.deselect();
    
    doc.flatten();
    
    // Precise card dimension adjustment
    doc.resizeImage(UnitValue(cardW,"px"), UnitValue(cardH,"px"), dpi, ResampleMethod.BICUBIC);
}

function pasteAndBakeLayer(sourceDoc, targetDoc, targetX, targetY) {
    app.activeDocument = sourceDoc;
    sourceDoc.selection.selectAll();
    sourceDoc.selection.copy();
    sourceDoc.selection.deselect();
    
    app.activeDocument = targetDoc;
    
    var selBounds = [
        [targetX, targetY],
        [targetX + cardW, targetY],
        [targetX + cardW, targetY + cardH],
        [targetX, targetY + cardH]
    ];
    
    targetDoc.selection.select(selBounds);
    targetDoc.paste(true); 
    targetDoc.selection.deselect();
    
    // Ctrl+E workflow to remove layer mask completely
    var pastedLayer = targetDoc.activeLayer;
    var dummyLayer = targetDoc.artLayers.add(); 
    dummyLayer.move(pastedLayer, ElementPlacement.PLACEAFTER); 
    targetDoc.activeLayer = pastedLayer; 
    pastedLayer.merge(); 

}

// Paint the supplied edge widths directly onto the currently active card layer.
// Separate widths allow two adjacent card layers to share one exact 3px cut line.
function addCuttingStroke(targetDoc, targetX, targetY, leftWidth, rightWidth, topWidth, bottomWidth) {
    app.activeDocument = targetDoc;

    function fillEdge(left, top, right, bottom) {
        targetDoc.selection.select([[left, top], [right, top], [right, bottom], [left, bottom]]);
        targetDoc.selection.fill(black);
        targetDoc.selection.deselect();
    }

    if (topWidth > 0)    fillEdge(targetX, targetY, targetX + cardW, targetY + topWidth);
    if (bottomWidth > 0) fillEdge(targetX, targetY + cardH - bottomWidth, targetX + cardW, targetY + cardH);
    if (leftWidth > 0)   fillEdge(targetX, targetY, targetX + leftWidth, targetY + cardH);
    if (rightWidth > 0)  fillEdge(targetX + cardW - rightWidth, targetY, targetX + cardW, targetY + cardH);
}

// Main operational loop
for(var i=0; i<totalPairs; i++){
    var file = files[i];

    var opt1 = new PDFOpenOptions();
    opt1.page = 1; opt1.resolution = dpi;
    var frontDoc = app.open(file, opt1);

    var opt2 = new PDFOpenOptions();
    opt2.page = 2; opt2.resolution = dpi;
    var backDoc = app.open(file, opt2);

    prepareDoc(frontDoc);
    prepareDoc(backDoc);

    var frontX = currentX;
    var backX = currentX + cardW;
    // The next row overlaps this row by 1px. Two 2px edge strips therefore
    // produce one visible 3px horizontal cut line, never a doubled 6px line.
    var topStroke = (i == 0) ? strokePX : 2;
    var bottomStroke = (i == totalPairs - 1) ? strokePX : 2;

    pasteAndBakeLayer(frontDoc, printDoc, frontX, currentY);
    // The two side-by-side cards do not overlap: 1px + 2px gives one 3px line.
    addCuttingStroke(printDoc, frontX, currentY, strokePX, 1, topStroke, bottomStroke);
    pasteAndBakeLayer(backDoc, printDoc, backX, currentY);
    addCuttingStroke(printDoc, backX, currentY, 2, strokePX, topStroke, bottomStroke);

    frontDoc.close(SaveOptions.DONOTSAVECHANGES);
    backDoc.close(SaveOptions.DONOTSAVECHANGES);

    // Shift down by card height MINUS 1 pixel to eliminate anti-aliasing white gaps
    currentY += (pairH - 1); 
}

alert("Fixed! Every front and back card now has an exact 3px black cutting stroke.");
