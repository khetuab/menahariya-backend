// backend/src/controllers/promotionController.js
const Promotion = require('../models/Promotion');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

console.log('🔧 Loading promotionController.js...');

// Check if Promotion model loaded
console.log('📦 Promotion model loaded:', !!Promotion);

// Admin Controllers
exports.createPromotion = catchAsync(async (req, res, next) => {
  console.log('📝 createPromotion called');
  const {
    title, description, imageUrl, linkType, linkUrl, buttonText,
    discountCode, discountPercentage, validFrom, validUntil,
    targetAudience, priority
  } = req.body;

  console.log('📦 Creating promotion:', { title, description });

  if (!title || !description || !imageUrl || !validFrom || !validUntil) {
    console.log('❌ Missing required fields');
    return next(new AppError('Missing required fields', 400));
  }

  const promotion = await Promotion.create({
    title, description, imageUrl,
    linkType: linkType || 'web',
    linkUrl: linkUrl || '',
    buttonText: buttonText || 'Learn More',
    discountCode: discountCode || null,
    discountPercentage: discountPercentage || 0,
    validFrom: new Date(validFrom),
    validUntil: new Date(validUntil),
    targetAudience: targetAudience || ['all'],
    priority: priority || 0,
    createdBy: req.user.id,
  });

  console.log('✅ Promotion created:', promotion._id);
  res.status(201).json({ success: true, data: promotion, message: 'Promotion created' });
});

exports.getAllPromotions = catchAsync(async (req, res, next) => {
  console.log('📋 getAllPromotions called');
  const { page = 1, limit = 20, status, search } = req.query;
  const query = {};
  
  if (status === 'active') {
    query.isActive = true;
    query.validFrom = { $lte: new Date() };
    query.validUntil = { $gte: new Date() };
  } else if (status === 'expired') {
    query.validUntil = { $lt: new Date() };
  } else if (status === 'inactive') {
    query.isActive = false;
  }
  
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }
  
  const skip = (parseInt(page) - 1) * parseInt(limit);
  const promotions = await Promotion.find(query)
    .populate('createdBy', 'fullName email')
    .sort({ priority: -1, createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit));
  
  const total = await Promotion.countDocuments(query);
  
  console.log(`✅ Found ${promotions.length} promotions`);
  res.status(200).json({
    success: true,
    data: promotions,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
  });
});

exports.getPromotionById = catchAsync(async (req, res, next) => {
  console.log('🔍 getPromotionById called for:', req.params.id);
  const promotion = await Promotion.findById(req.params.id).populate('createdBy', 'fullName email');
  if (!promotion) return next(new AppError('Promotion not found', 404));
  res.status(200).json({ success: true, data: promotion });
});

exports.updatePromotion = catchAsync(async (req, res, next) => {
  console.log('✏️ updatePromotion called for:', req.params.id);
  const promotion = await Promotion.findById(req.params.id);
  if (!promotion) return next(new AppError('Promotion not found', 404));
  
  const allowed = ['title', 'description', 'imageUrl', 'linkType', 'linkUrl', 'buttonText', 'discountCode', 'discountPercentage', 'validFrom', 'validUntil', 'targetAudience', 'priority', 'isActive'];
  allowed.forEach(field => { if (req.body[field] !== undefined) promotion[field] = req.body[field]; });
  
  await promotion.save();
  res.status(200).json({ success: true, data: promotion, message: 'Promotion updated' });
});

exports.deletePromotion = catchAsync(async (req, res, next) => {
  console.log('🗑️ deletePromotion called for:', req.params.id);
  const promotion = await Promotion.findById(req.params.id);
  if (!promotion) return next(new AppError('Promotion not found', 404));
  await promotion.deleteOne();
  res.status(200).json({ success: true, message: 'Promotion deleted' });
});

exports.togglePromotionStatus = catchAsync(async (req, res, next) => {
  console.log('🔄 togglePromotionStatus called for:', req.params.id);
  const promotion = await Promotion.findById(req.params.id);
  if (!promotion) return next(new AppError('Promotion not found', 404));
  promotion.isActive = !promotion.isActive;
  await promotion.save();
  res.status(200).json({ success: true, data: promotion, message: promotion.isActive ? 'Activated' : 'Deactivated' });
});

// User Controllers
exports.getActivePromotions = catchAsync(async (req, res, next) => {
  console.log('🎯 getActivePromotions called for user:', req.user?.role);
  const userRole = req.user?.role || 'passenger';
  const now = new Date();
  const promotions = await Promotion.find({
    isActive: true,
    validFrom: { $lte: now },
    validUntil: { $gte: now },
    targetAudience: { $in: ['all', userRole] },
  }).sort({ priority: -1, createdAt: -1 });
  console.log(`✅ Found ${promotions.length} active promotions`);
  res.status(200).json({ success: true, data: promotions });
});

exports.trackView = catchAsync(async (req, res, next) => {
  console.log('👁️ trackView called for:', req.params.id);
  const promotion = await Promotion.findById(req.params.id);
  if (!promotion) return next(new AppError('Promotion not found', 404));
  promotion.views = (promotion.views || 0) + 1;
  await promotion.save();
  res.status(200).json({ success: true, message: 'View tracked' });
});

exports.trackClick = catchAsync(async (req, res, next) => {
  console.log('👆 trackClick called for:', req.params.id);
  const promotion = await Promotion.findById(req.params.id);
  if (!promotion) return next(new AppError('Promotion not found', 404));
  promotion.clicks = (promotion.clicks || 0) + 1;
  await promotion.save();
  res.status(200).json({ success: true, data: { linkUrl: promotion.linkUrl, linkType: promotion.linkType } });
});

console.log('✅ promotionController.js loaded successfully');