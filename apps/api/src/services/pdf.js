const PDFDocument = require('pdfkit');
const { formatPkrText } = require('../utils/money');

function formatDateStr(date) {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Karachi',
  });
}

function streamVoucherPdf({ voucher, student, res }) {
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${voucher.voucherNo}.pdf"`);
  doc.pipe(res);

  doc.fontSize(20).fillColor('#0037b1').text('Osqure for Education', { align: 'left' });
  doc.fontSize(10).fillColor('#4a5370').text('Monthly Fee Voucher');
  doc.moveDown(1);

  doc.fontSize(12).fillColor('#14213d');
  doc.text(`Voucher No: ${voucher.voucherNo}`);
  doc.text(`Billing Month: ${voucher.month}`);
  doc.text(`Due Date: ${formatDateStr(voucher.dueDate)}`);
  doc.text(`Status: ${String(voucher.status).toUpperCase()}`);
  doc.moveDown(0.75);

  if (student) {
    doc.text(`Student: ${student.fullName} (${student.rollNo})`);
    doc.text(`Parent Name: ${student.parentName || '—'}`);
    doc.text(`Phone: ${student.phone || '—'}`);
    doc.moveDown(1);
  }

  doc.fontSize(12).fillColor('#0037b1').text('Fee Breakdown');
  doc.moveDown(0.3);
  doc.fontSize(11).fillColor('#14213d');

  (voucher.lines || []).forEach((line, idx) => {
    const label =
      line.label ||
      (line.batchId?.name ? `Batch: ${line.batchId.name}` : `Fee Item #${idx + 1}`);
    doc.text(`${label} — ${formatPkrText(line.amount)}`);
  });

  doc.moveDown(0.5);
  if (voucher.discount > 0) doc.text(`Discount: -${formatPkrText(voucher.discount)}`);
  if (voucher.fine > 0) doc.text(`Late Fine: ${formatPkrText(voucher.fine)}`);
  doc.fontSize(13).text(`Total Payable: ${formatPkrText(voucher.total)}`);
  doc.fontSize(11).text(`Paid Amount: ${formatPkrText(voucher.paidAmount)}`);
  doc.fontSize(12).text(`Remaining Balance: ${formatPkrText(voucher.total - voucher.paidAmount)}`);

  doc.end();
}

function streamReceiptPdf({ receipt, payment, voucher, student, res }) {
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${receipt.receiptNo}.pdf"`);
  doc.pipe(res);

  doc.fontSize(20).fillColor('#0037b1').text('Osqure for Education', { align: 'left' });
  doc.fontSize(10).fillColor('#4a5370').text('Official Fee Payment Receipt');
  doc.moveDown(1);

  doc.fontSize(12).fillColor('#14213d');
  doc.text(`Receipt No: ${receipt.receiptNo}`);
  doc.text(`Issued At: ${formatDateStr(receipt.issuedAt)}`);
  doc.text(`Voucher No: ${voucher?.voucherNo || '—'} (${voucher?.month || '—'})`);
  doc.moveDown(0.75);

  if (student) {
    doc.text(`Student: ${student.fullName} (${student.rollNo})`);
    doc.text(`Parent Name: ${student.parentName || '—'}`);
    doc.moveDown(0.75);
  }

  doc.fontSize(14).fillColor('#006e2d').text(`Amount Paid: ${formatPkrText(receipt.amount)}`);
  doc.fontSize(11).fillColor('#14213d');
  doc.text(`Payment Method: ${String(payment?.method || 'cash').toUpperCase()}`);
  if (payment?.transactionId) {
    doc.text(`Transaction ID: ${payment.transactionId}`);
  }

  doc.end();
}

module.exports = {
  streamVoucherPdf,
  streamReceiptPdf,
};
