// src/middleware/upload.js

const multer = require('multer');
const path = require('path');
const fs = require('fs');
const AppError = require('../utils/AppError');

// Ensure upload directories exist
const createDirIfNotExists = (dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

// Create upload directories
createDirIfNotExists('uploads/avatars');
createDirIfNotExists('uploads/incidents');
createDirIfNotExists('uploads/tickets');
createDirIfNotExists('uploads/cargo');

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let uploadPath = 'uploads/';
    
    // Determine folder based on field name
    if (file.fieldname === 'avatar') {
      uploadPath += 'avatars';
    } else if (file.fieldname === 'attachments' || file.fieldname === 'incident') {
      uploadPath += 'incidents';
    } else if (file.fieldname === 'ticket') {
      uploadPath += 'tickets';
    } else if (file.fieldname === 'cargo') {
      uploadPath += 'cargo';
    } else {
      uploadPath += 'misc';
    }
    
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    // Create unique filename
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const fieldName = file.fieldname;
    cb(null, fieldName + '-' + uniqueSuffix + ext);
  }
});

// File filter - allowed file types
const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    'image/jpeg', 
    'image/jpg', 
    'image/png', 
    'image/gif', 
    'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ];
  
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new AppError('Invalid file type. Only JPEG, PNG, GIF, WebP, PDF, DOC, DOCX, and TXT files are allowed.', 400), false);
  }
};

// Configure multer with limits
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: fileFilter
});

// Single file upload middleware
exports.uploadSingle = (fieldName) => {
  return (req, res, next) => {
    const uploadMiddleware = upload.single(fieldName);
    uploadMiddleware(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError('File too large. Maximum size is 5MB.', 400));
        }
        if (err.code === 'LIMIT_FILE_COUNT') {
          return next(new AppError('Too many files.', 400));
        }
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(new AppError('Unexpected field name.', 400));
        }
        return next(new AppError(err.message, 400));
      } else if (err) {
        return next(err);
      }
      next();
    });
  };
};

// Multiple files upload middleware
exports.uploadMultiple = (fieldName, maxCount = 5) => {
  return (req, res, next) => {
    const uploadMiddleware = upload.array(fieldName, maxCount);
    uploadMiddleware(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError('File too large. Maximum size is 5MB.', 400));
        }
        if (err.code === 'LIMIT_FILE_COUNT') {
          return next(new AppError(`Too many files. Maximum ${maxCount} files allowed.`, 400));
        }
        return next(new AppError(err.message, 400));
      } else if (err) {
        return next(err);
      }
      next();
    });
  };
};

// Multiple fields upload middleware
exports.uploadFields = (fields) => {
  return (req, res, next) => {
    const uploadMiddleware = upload.fields(fields);
    uploadMiddleware(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        return next(new AppError(err.message, 400));
      } else if (err) {
        return next(err);
      }
      next();
    });
  };
};

// Upload any (for flexibility)
exports.uploadAny = upload.any();

// Error handling for multer
exports.handleUploadError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError('File too large. Maximum size is 5MB.', 400));
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return next(new AppError('Too many files.', 400));
    }
    return next(new AppError(err.message, 400));
  }
  next(err);
};

// Cleanup old files utility
exports.cleanupOldFiles = async (days = 7) => {
  const uploadDirs = [
    'uploads/avatars', 
    'uploads/incidents', 
    'uploads/tickets',
    'uploads/cargo',
    'uploads/misc'
  ];
  
  const now = Date.now();
  const maxAge = days * 24 * 60 * 60 * 1000;

  uploadDirs.forEach(dir => {
    if (fs.existsSync(dir)) {
      fs.readdir(dir, (err, files) => {
        if (err) {
          console.error(`Error reading directory ${dir}:`, err);
          return;
        }
        
        files.forEach(file => {
          const filePath = path.join(dir, file);
          fs.stat(filePath, (err, stats) => {
            if (err) {
              console.error(`Error getting stats for ${filePath}:`, err);
              return;
            }
            
            if (now - stats.mtimeMs > maxAge) {
              fs.unlink(filePath, err => {
                if (err) {
                  console.error(`Failed to delete ${filePath}:`, err);
                } else {
                  console.log(`🧹 Deleted old file: ${filePath}`);
                }
              });
            }
          });
        });
      });
    }
  });
};

// Get file info
exports.getFileInfo = (file) => {
  if (!file) return null;
  
  return {
    filename: file.filename,
    originalName: file.originalname,
    path: file.path,
    size: file.size,
    mimetype: file.mimetype,
    url: `/uploads/${file.path.split('uploads/')[1]}`,
    uploadedAt: new Date().toISOString()
  };
};

// Validate file type
exports.validateFileType = (file, allowedTypes) => {
  return allowedTypes.includes(file.mimetype);
};

// Validate file size
exports.validateFileSize = (file, maxSizeInMB = 5) => {
  const maxSize = maxSizeInMB * 1024 * 1024;
  return file.size <= maxSize;
};