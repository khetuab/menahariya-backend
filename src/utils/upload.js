// src/utils/upload.js

const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const AppError = require('./AppError');

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'demo',
  api_key: process.env.CLOUDINARY_API_KEY || 'demo',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'demo'
});

/**
 * Upload file to Cloudinary
 * @param {string} filePath - Path to the file
 * @param {Object} options - Upload options
 * @returns {Promise<Object>} - Cloudinary upload result
 */
exports.uploadToCloudinary = async (filePath, options = {}) => {
  try {
    // Default options
    const uploadOptions = {
      folder: 'menahariya',
      use_filename: true,
      unique_filename: true,
      overwrite: false,
      ...options
    };

    // Upload to Cloudinary
    const result = await cloudinary.uploader.upload(filePath, uploadOptions);
    
    // Delete local file after upload (optional)
    try {
      fs.unlinkSync(filePath);
    } catch (unlinkError) {
      console.warn('Could not delete local file:', unlinkError.message);
    }
    
    return {
      secure_url: result.secure_url,
      public_id: result.public_id,
      width: result.width,
      height: result.height,
      format: result.format,
      bytes: result.bytes
    };
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    throw new AppError('Failed to upload file to cloud storage', 500);
  }
};

/**
 * Upload multiple files to Cloudinary
 * @param {Array<string>} filePaths - Array of file paths
 * @param {Object} options - Upload options
 * @returns {Promise<Array>} - Array of upload results
 */
exports.uploadMultipleToCloudinary = async (filePaths, options = {}) => {
  try {
    const uploadPromises = filePaths.map(filePath => 
      exports.uploadToCloudinary(filePath, options)
    );
    
    return await Promise.all(uploadPromises);
  } catch (error) {
    console.error('Multiple Cloudinary upload error:', error);
    throw new AppError('Failed to upload files to cloud storage', 500);
  }
};

/**
 * Delete file from Cloudinary
 * @param {string} publicId - Public ID of the file
 * @returns {Promise<Object>} - Deletion result
 */
exports.deleteFromCloudinary = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    return result;
  } catch (error) {
    console.error('Cloudinary deletion error:', error);
    throw new AppError('Failed to delete file from cloud storage', 500);
  }
};

/**
 * Get file from Cloudinary by public ID
 * @param {string} publicId - Public ID of the file
 * @returns {Promise<Object>} - File details
 */
exports.getCloudinaryFile = async (publicId) => {
  try {
    const result = await cloudinary.api.resource(publicId);
    return result;
  } catch (error) {
    console.error('Cloudinary fetch error:', error);
    throw new AppError('Failed to fetch file from cloud storage', 500);
  }
};