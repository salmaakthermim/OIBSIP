import mongoose from 'mongoose';
import Ingredient from '../models/Ingredient.js';
import Pizza from '../models/Pizza.js';

export const PIZZA_SIZES = {
  regular: { id: 'regular', label: 'Regular (8")', extraPrice: 0 },
  medium: { id: 'medium', label: 'Medium (10")', extraPrice: 80 },
  large: { id: 'large', label: 'Large (12")', extraPrice: 150 },
};

export const CRUST_OPTIONS = {
  thin: { id: 'thin', name: 'Thin Italian Sourdough', extraPrice: 0 },
  'cheese-burst': { id: 'cheese-burst', name: 'Cheese Burst Lava Crust', extraPrice: 60 },
  thick: { id: 'thick', name: 'Thick Golden Pan Crust', extraPrice: 30 },
  wheat: { id: 'wheat', name: 'Whole Wheat Multigrain', extraPrice: 40 },
};

export const DELIVERY_FEE = 0;

/**
 * Validates selected ingredients, stock, and computes order totals strictly from MongoDB.
 * Never trusts price/total values supplied by the client.
 */
export const computeServerOrderPricing = async ({
  pizzaId = null,
  sizeId = 'medium',
  crustId = 'thin',
  selectedIngredients = {},
  quantity = 1,
}) => {
  const qty = Number.parseInt(quantity, 10);
  if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
    const err = new Error('Quantity must be an integer between 1 and 50');
    err.statusCode = 400;
    throw err;
  }

  const { base, sauce, cheese, vegetables = [] } = selectedIngredients || {};
  if (!base || !sauce || !cheese) {
    const err = new Error('Base, sauce and cheese are required');
    err.statusCode = 400;
    throw err;
  }

  const uniqueVegIds = [...new Set((Array.isArray(vegetables) ? vegetables : []).map(String))];
  const allIds = [base, sauce, cheese, ...uniqueVegIds].map(String);

  for (const id of allIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      const err = new Error('Invalid ingredient selection');
      err.statusCode = 400;
      throw err;
    }
  }

  const ingredientDocs = await Ingredient.find({
    _id: { $in: allIds },
    isActive: true,
  });

  const docMap = new Map(ingredientDocs.map((doc) => [doc._id.toString(), doc]));

  const baseDoc = docMap.get(String(base));
  const sauceDoc = docMap.get(String(sauce));
  const cheeseDoc = docMap.get(String(cheese));
  const vegDocs = uniqueVegIds.map((id) => docMap.get(id)).filter(Boolean);

  if (!baseDoc || baseDoc.category !== 'base') {
    const err = new Error('Selected pizza base is invalid or unavailable');
    err.statusCode = 400;
    throw err;
  }
  if (!sauceDoc || sauceDoc.category !== 'sauce') {
    const err = new Error('Selected sauce is invalid or unavailable');
    err.statusCode = 400;
    throw err;
  }
  if (!cheeseDoc || cheeseDoc.category !== 'cheese') {
    const err = new Error('Selected cheese is invalid or unavailable');
    err.statusCode = 400;
    throw err;
  }
  if (vegDocs.length !== uniqueVegIds.length || vegDocs.some((v) => v.category !== 'vegetable')) {
    const err = new Error('One or more selected vegetables are invalid or unavailable');
    err.statusCode = 400;
    throw err;
  }

  const requiredDocs = [baseDoc, sauceDoc, cheeseDoc, ...vegDocs];
  const insufficient = requiredDocs.filter((doc) => doc.stock < qty).map((doc) => doc.name);
  if (insufficient.length > 0) {
    const err = new Error(`Insufficient stock for: ${insufficient.join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  let unitPrice = 0;
  let pizzaDoc = null;
  let pizzaName = 'Custom Craft Pizza';
  let pizzaSize = '';
  let pizzaCrust = baseDoc.name;

  if (pizzaId) {
    if (!mongoose.Types.ObjectId.isValid(String(pizzaId))) {
      const err = new Error('Invalid pizza reference');
      err.statusCode = 400;
      throw err;
    }

    pizzaDoc = await Pizza.findById(pizzaId);
    if (!pizzaDoc || pizzaDoc.isAvailable === false) {
      const err = new Error('Selected pizza is not available');
      err.statusCode = 404;
      throw err;
    }

    const sizeObj = PIZZA_SIZES[sizeId || 'medium'];
    const crustObj = CRUST_OPTIONS[crustId || 'thin'];
    if (!sizeObj) {
      const err = new Error('Invalid pizza size selected');
      err.statusCode = 400;
      throw err;
    }
    if (!crustObj) {
      const err = new Error('Invalid crust option selected');
      err.statusCode = 400;
      throw err;
    }

    unitPrice = pizzaDoc.basePrice + sizeObj.extraPrice + crustObj.extraPrice;
    pizzaName = `${pizzaDoc.name} (${sizeObj.label})`;
    pizzaSize = sizeObj.label;
    pizzaCrust = crustObj.name;
  } else {
    unitPrice = requiredDocs.reduce((sum, doc) => sum + Number(doc.price || 0), 0);
  }

  const subtotal = Math.round(unitPrice * qty);
  const deliveryFee = DELIVERY_FEE;
  const totalAmount = subtotal + deliveryFee;

  return {
    pizzaDoc,
    pizzaName,
    pizzaSize,
    pizzaCrust,
    resolvedIngredients: {
      base: baseDoc._id,
      sauce: sauceDoc._id,
      cheese: cheeseDoc._id,
      vegetables: vegDocs.map((v) => v._id),
    },
    quantity: qty,
    unitPrice,
    subtotal,
    deliveryFee,
    totalAmount,
  };
};
