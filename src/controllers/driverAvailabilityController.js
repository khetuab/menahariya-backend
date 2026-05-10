// src/controllers/driverAvailabilityController.js

const DriverAvailability = require('../models/DriverAvailability');
const User = require('../models/User');

class DriverAvailabilityController {
  
  // Get driver availability settings
  async getAvailabilitySettings(req, res) {
    try {
      const driverId = req.user._id;
      
      let settings = await DriverAvailability.findOne({ driver: driverId });
      
      if (!settings) {
        // Create default settings
        settings = new DriverAvailability({ driver: driverId });
        await settings.save();
      }
      
      res.status(200).json({
        success: true,
        data: {
          workingHours: settings.workingHours ? Object.fromEntries(settings.workingHours) : {},
          customWorkingHours: settings.customWorkingHours ? Object.fromEntries(settings.customWorkingHours) : {},
          restDays: settings.restDays ? Object.fromEntries(settings.restDays) : {},
          preferredTripTypes: settings.preferredTripTypes ? Object.fromEntries(settings.preferredTripTypes) : {},
          autoAcceptTrips: settings.autoAcceptTrips || false,
          maxTripDistance: settings.maxTripDistance || 100,
          isOnline: settings.isOnline || false
        }
      });
      
    } catch (error) {
      console.error('Error getting availability settings:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get availability settings',
        error: error.message
      });
    }
  }
  
  // Update driver availability settings
  async updateAvailabilitySettings(req, res) {
    try {
      const driverId = req.user._id;
      
      const {
        workingHours,
        restDays,
        preferredTripTypes,
        autoAcceptTrips,
        maxTripDistance
      } = req.body;
      
      let settings = await DriverAvailability.findOne({ driver: driverId });
      
      if (!settings) {
        settings = new DriverAvailability({ driver: driverId });
      }
      
      // Update fields if provided
      if (workingHours && typeof workingHours === 'object') {
        const regularHours = {};
        const customHours = {};
        
        Object.entries(workingHours).forEach(([day, hours]) => {
          if (hours && typeof hours === 'object') {
            if (hours.isCustom) {
              customHours[day] = {
                startTime: hours.startTime || '09:00',
                endTime: hours.endTime || '17:00',
                isClosed: hours.isClosed || false,
                isCustom: true
              };
            } else {
              regularHours[day] = {
                startTime: hours.startTime || '09:00',
                endTime: hours.endTime || '17:00',
                isClosed: hours.isClosed || false,
                isCustom: false
              };
            }
          }
        });
        
        if (Object.keys(regularHours).length > 0) {
          settings.workingHours = new Map(Object.entries(regularHours));
        }
        if (Object.keys(customHours).length > 0) {
          settings.customWorkingHours = new Map(Object.entries(customHours));
        }
      }
      
      if (restDays && typeof restDays === 'object') {
        settings.restDays = new Map(Object.entries(restDays));
      }
      
      if (preferredTripTypes && typeof preferredTripTypes === 'object') {
        settings.preferredTripTypes = new Map(Object.entries(preferredTripTypes));
      }
      
      if (autoAcceptTrips !== undefined) {
        settings.autoAcceptTrips = autoAcceptTrips;
      }
      
      if (maxTripDistance !== undefined) {
        settings.maxTripDistance = maxTripDistance;
      }
      
      await settings.save();
      
      res.status(200).json({
        success: true,
        message: 'Availability settings updated successfully',
        data: {
          workingHours: Object.fromEntries(settings.workingHours || new Map()),
          customWorkingHours: Object.fromEntries(settings.customWorkingHours || new Map()),
          restDays: Object.fromEntries(settings.restDays || new Map()),
          preferredTripTypes: Object.fromEntries(settings.preferredTripTypes || new Map()),
          autoAcceptTrips: settings.autoAcceptTrips,
          maxTripDistance: settings.maxTripDistance,
          isOnline: settings.isOnline
        }
      });
      
    } catch (error) {
      console.error('Error updating availability settings:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update availability settings',
        error: error.message
      });
    }
  }
  
  // Update driver online/offline status
  async updateDriverStatus(req, res) {
    try {
      const driverId = req.user._id;
      const { status } = req.body;
      const isOnline = status === 'online';
      
      // Update in User model
      const user = await User.findByIdAndUpdate(
        driverId,
        {
          isOnline: isOnline,
          lastStatusUpdate: new Date(),
          isAvailable: isOnline
        },
        { new: true }
      );
      
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }
      
      // Update in DriverAvailability
      let settings = await DriverAvailability.findOne({ driver: driverId });
      if (!settings) {
        settings = new DriverAvailability({ driver: driverId });
      }
      settings.isOnline = isOnline;
      await settings.save();
      
      res.status(200).json({
        success: true,
        message: `Driver is now ${status}`,
        data: { 
          isOnline: isOnline,
          user: {
            id: user._id,
            fullName: user.fullName,
            isOnline: user.isOnline
          }
        }
      });
      
    } catch (error) {
      console.error('Error updating driver status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update driver status',
        error: error.message
      });
    }
  }
}

module.exports = new DriverAvailabilityController();