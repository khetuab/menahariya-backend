// backend/src/services/driverAvailabilityService.js

const DriverAvailability = require('../models/DriverAvailability');
const User = require('../models/User');

class DriverAvailabilityService {
  
  async checkDriverAvailability(driverId, tripDetails) {
    const reasons = [];
    
    try {
      // Get driver data
      const driver = await User.findById(driverId);
      if (!driver) {
        return { available: false, reasons: ['Driver not found'] };
      }
      
      console.log(`🔍 Checking availability for driver: ${driver.fullName}`);
      console.log(`📅 Trip time: ${tripDetails.departureTime}`);
      console.log(`📏 Distance: ${tripDetails.distance} km`);
      
      // Check 1: Driver is online
      if (!driver.isOnline) {
        reasons.push('Driver is currently offline');
        console.log('❌ Driver is offline');
      } else {
        console.log('✅ Driver is online');
      }
      
      // Check 2: Driver is active
      if (!driver.isActive) {
        reasons.push('Driver account is inactive');
        console.log('❌ Driver account inactive');
      }
      
      // Get availability settings
      let settings = await DriverAvailability.findOne({ driver: driverId });
      if (!settings) {
        settings = new DriverAvailability({ driver: driverId });
        await settings.save();
        console.log('📝 Created default availability settings for driver');
      }
      
      // Check 3: Rest days
      const tripDate = new Date(tripDetails.departureTime);
      const dayOfWeek = tripDate.toLocaleDateString('en-US', { weekday: 'long' });
      
      const isRestDay = settings.restDays.get(dayOfWeek) === true;
      if (isRestDay) {
        reasons.push(`Driver is on rest day on ${dayOfWeek}s`);
        console.log(`❌ ${dayOfWeek} is a rest day`);
      } else {
        console.log(`✅ ${dayOfWeek} is not a rest day`);
      }
      
      // Check 4: Working hours
      const tripTime = tripDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
      let workingHours = settings.customWorkingHours.get(dayOfWeek);
      if (!workingHours) {
        workingHours = settings.workingHours.get(dayOfWeek);
      }
      
      if (workingHours && !workingHours.isClosed) {
        const isWithinHours = this.isTimeWithinRange(tripTime, workingHours.startTime, workingHours.endTime);
        if (!isWithinHours) {
          reasons.push(`Trip time ${tripTime} is outside working hours (${workingHours.startTime} - ${workingHours.endTime})`);
          console.log(`❌ Time ${tripTime} outside working hours ${workingHours.startTime}-${workingHours.endTime}`);
        } else {
          console.log(`✅ Time ${tripTime} within working hours`);
        }
      } else if (!workingHours || workingHours.isClosed) {
        reasons.push(`Driver is not available on ${dayOfWeek}`);
        console.log(`❌ Driver not available on ${dayOfWeek}`);
      }
      
      // Check 5: Max trip distance
      const tripDistance = tripDetails.distance || 0;
      const maxDistance = settings.maxTripDistance || 100;
      if (tripDistance > maxDistance) {
        reasons.push(`Trip distance (${tripDistance}km) exceeds driver's limit (${maxDistance}km)`);
        console.log(`❌ Distance ${tripDistance}km > limit ${maxDistance}km`);
      } else {
        console.log(`✅ Distance ${tripDistance}km within limit ${maxDistance}km`);
      }
      
      // Check 6: Preferred trip types
      const tripType = tripDetails.type || 'Standard';
      const prefersType = settings.preferredTripTypes.get(tripType);
      if (prefersType === false) {
        reasons.push(`Driver does not prefer ${tripType} trips`);
        console.log(`❌ Driver does not prefer ${tripType} trips`);
      } else {
        console.log(`✅ Driver prefers ${tripType} trips`);
      }
      
      // Check 7: Current trip count
      const currentTrips = await this.getDriverCurrentTripCount(driverId);
      if (currentTrips >= settings.maxConcurrentTrips) {
        reasons.push(`Driver already has ${currentTrips} active trip(s) (max: ${settings.maxConcurrentTrips})`);
        console.log(`❌ Driver has ${currentTrips} active trips`);
      } else {
        console.log(`✅ Driver has ${currentTrips} active trips`);
      }
      
      const isAvailable = reasons.length === 0;
      console.log(`📊 Final availability: ${isAvailable ? 'AVAILABLE ✅' : 'UNAVAILABLE ❌'}`);
      if (!isAvailable) {
        console.log(`📋 Reasons: ${reasons.join(', ')}`);
      }
      
      return {
        available: isAvailable,
        reasons: reasons,
        autoAccept: settings.autoAcceptTrips || false,
        settings: settings,
        driver: {
          id: driver._id,
          name: driver.fullName,
          phone: driver.phone,
          rating: driver.rating,
          isOnline: driver.isOnline
        }
      };
      
    } catch (error) {
      console.error('Error checking driver availability:', error);
      return {
        available: false,
        reasons: ['Error checking driver availability'],
        error: error.message
      };
    }
  }
  
  isTimeWithinRange(time, startTime, endTime) {
    const toMinutes = (t) => {
      const [hours, minutes] = t.split(':').map(Number);
      return hours * 60 + minutes;
    };
    
    const current = toMinutes(time);
    const start = toMinutes(startTime);
    const end = toMinutes(endTime);
    
    // Handle overnight ranges (e.g., 22:00 to 06:00)
    if (start > end) {
      return current >= start || current <= end;
    }
    return current >= start && current <= end;
  }
  
  async getDriverCurrentTripCount(driverId) {
    const Trip = require('../models/Trip');
    const activeStatuses = ['scheduled', 'departed', 'in_transit', 'delayed'];
    
    const count = await Trip.countDocuments({
      driverId: driverId,
      status: { $in: activeStatuses },
      departureTime: { $gte: new Date() }
    });
    
    return count;
  }
  
  async getAvailableDrivers(tripDetails) {
    try {
      const drivers = await User.find({
        role: 'driver',
        isActive: true
      });
      
      const availableDrivers = [];
      
      for (const driver of drivers) {
        const availability = await this.checkDriverAvailability(driver._id, tripDetails);
        
        availableDrivers.push({
          driver: {
            id: driver._id,
            name: driver.fullName,
            phone: driver.phone,
            rating: driver.rating,
            totalTrips: driver.totalTrips,
            profileImage: driver.profileImage,
            isOnline: driver.isOnline
          },
          available: availability.available,
          reasons: availability.reasons,
          autoAccept: availability.autoAccept
        });
      }
      
      // Sort: available drivers first, then by rating
      availableDrivers.sort((a, b) => {
        if (a.available && !b.available) return -1;
        if (!a.available && b.available) return 1;
        return (b.driver.rating || 0) - (a.driver.rating || 0);
      });
      
      return availableDrivers;
      
    } catch (error) {
      console.error('Error getting available drivers:', error);
      return [];
    }
  }
  
  async autoAssignDriver(tripDetails, excludeDriverId = null) {
    try {
      const availableDrivers = await this.getAvailableDrivers(tripDetails);
      
      const candidates = availableDrivers.filter(d => 
        d.available && 
        (!excludeDriverId || d.driver.id.toString() !== excludeDriverId)
      );
      
      if (candidates.length === 0) {
        return {
          success: false,
          message: 'No available drivers found for this trip',
          drivers: availableDrivers
        };
      }
      
      // Select best driver (highest rating, then auto-accept preference)
      candidates.sort((a, b) => {
        if (a.autoAccept && !b.autoAccept) return -1;
        if (!a.autoAccept && b.autoAccept) return 1;
        return (b.driver.rating || 0) - (a.driver.rating || 0);
      });
      
      const selectedDriver = candidates[0];
      
      return {
        success: true,
        message: 'Driver auto-assigned successfully',
        driver: selectedDriver.driver,
        autoAccept: selectedDriver.autoAccept
      };
      
    } catch (error) {
      console.error('Error auto-assigning driver:', error);
      return {
        success: false,
        message: 'Failed to auto-assign driver',
        error: error.message
      };
    }
  }
  
  async notifyDriverAssignment(driverId, tripDetails) {
    try {
      // Implementation for notifications
      console.log(`📧 Would notify driver ${driverId} about trip assignment`);
    } catch (error) {
      console.error('Error notifying driver:', error);
    }
  }
}

module.exports = new DriverAvailabilityService();