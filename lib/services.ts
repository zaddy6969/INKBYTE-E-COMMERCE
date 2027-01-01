export type Guide = {
  title: string; summary: string; category: string; label: string; image: string;
  intro: string; choices: [string,string,string][]; tips: [string,string][]; action: string;
};

export const services: Record<string,Guide> = {
  'printing-in-peenya': {
    title: 'Printing services in Peenya, Bangalore', category: 'printing', label: 'Print studio', image: 'printing',
    summary: 'Order visiting cards, letterheads, flyers and packaging labels from Inkbyte in Peenya. Compare paper weights, print quantities and finishes online.',
    intro: 'Choose a print format, check the quantity price and send your artwork to our Peenya team. For a repeat run, include the last order reference.',
    choices: [
      ['visiting-cards','Visiting cards','Compare matte, gloss and foil finishes, then preview your name and logo.'],
      ['flyers','Flyers and leaflets','Pick a paper weight and compare quantities for a shop opening or event.'],
      ['letterheads','Letterheads','Choose standard stock for everyday letters or foil for a formal presentation.'],
      ['packaging-labels','Product labels','Send the label dimensions, surface and number of designs for a packaging quote.'],
    ],
    tips: [
      ['What should I send for a print quote?', 'Include the finished size, quantity, single or double-sided printing and the date you need the order. For multiple designs, give the quantity for each one.'],
      ['Can I collect an order in Peenya?', 'Call with your order reference to confirm collection arrangements before travelling. For delivery, include the destination PIN in your enquiry.'],
    ], action: 'Get a printing quote',
  },
  'corporate-gifts-bangalore': {
    title: 'Corporate gifting for Bangalore teams', category: 'corporate', label: 'Company orders', image: 'gifting',
    summary: 'Plan branded event gifts, client hampers and team merchandise in Bangalore. Select products and request a quote with a budget per person.',
    intro: 'Start with the occasion and your budget per person. Compare useful desk gifts, clothing and ready-made sets, or combine products for one bulk order.',
    choices: [
      ['corporate-hampers','Client gift sets','Compare the contents of each boxed combination before choosing a set.'],
      ['t-shirts','Bulk T-shirt printing','Share a size breakdown, shirt style and logo placement for crew or team orders.'],
      ['bottles','Logo bottles','Compare sizes and lid styles for off-sites, conferences and employee gifts.'],
      ['trophies-awards','Recognition awards','Prepare the recipient names and award titles in the order they should appear.'],
    ],
    tips: [
      ['How do I set a budget?', 'Multiply your headcount by your target cost per gift. Tell us whether this budget includes branding, packing, GST and delivery so we can quote the right combination.'],
      ['What if the order goes to several offices?', 'List the quantity and delivery PIN for each location. Our team will confirm packing, shipping costs and timing before production.'],
    ], action: 'Request a bulk quote',
  },
  'employee-welcome-kits': {
    title: 'Employee welcome kits in Bengaluru', category: 'corporate-hampers', label: 'Onboarding', image: 'gifting',
    summary: 'Build an employee joining kit with a branded notebook, pen, bottle and tote. Compare ready-made gift sets and plan quantities for new hires.',
    intro: 'Choose a ready-made box or put together the items your new hires will use on day one. Use the same headcount for each product in a custom kit.',
    choices: [
      ['notebooks','Start with a notebook','Choose a cover and format that leaves room for your company mark.'],
      ['pens','Add a matching pen','Compare finishes and allow space for a short logo or wordmark.'],
      ['drinkware','Choose a bottle or mug','Consider desk use, travel and the space inside your gift box.'],
      ['bags','Pack it in a bag','Check the dimensions against the notebook and bottle before confirming.'],
    ],
    tips: [
      ['Can the kits have individual names?', 'Tell us which items need names and how many need only the company logo. Confirm spelling and the final name list with our team before printing.'],
      ['How should I plan a joining batch?', 'Share the number of new starters, joining date and delivery PIN. Mention how many spare kits you need and whether they should be left unnamed.'],
    ], action: 'Get a kit quote',
  },
  'customised-gifts-online': {
    title: 'Customised gifts online', category: 'photo-frames', label: 'Personal gifts', image: 'drinkware',
    summary: 'Choose a personalised mug, photo frame, keychain or notebook. Compare styles online and send your design to Inkbyte in Bengaluru.',
    intro: 'Pick a gift to match the person, then tell us what to print. Check the minimum quantity on the product page before preparing your design.',
    choices: [
      ['mugs','Photo mugs','Choose a mug colour and tell us which way the picture should face.'],
      ['photo-frames','Personalised frames','Match the frame shape to a portrait, landscape or square photograph.'],
      ['keychains','Keychains','Short names and initials work well in a small print area.'],
      ['notebooks','Name notebooks','Choose a cover colour and check the spelling and capitalisation of the name.'],
    ],
    tips: [
      ['Which photograph should I use?', 'Choose the original high-resolution file and keep important details away from the edges. A screenshot or forwarded image may look soft when printed.'],
      ['What if I need it by a specific date?', 'Include your deadline and delivery PIN with the enquiry. We’ll check availability, customisation and delivery before you confirm.'],
    ], action: 'Ask about personalisation',
  },
};
