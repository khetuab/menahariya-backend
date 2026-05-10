// backend/src/controllers/adminDriverController.js

const DriverAvailability = require('../models/DriverAvailability');
const User = require('../models/User');
const DriverAvailabilityService = require('../services/driverAvailabilityService');

class AdminDriverController {
  
  // Check if a specific driver is available for a trip
  async checkDriverAvailability(req, res) {
    try {
      const { driverId, departureTime, distance, type } = req.body;

      if (!driverId) {
        return res.status(400).json({
          success: false,
          message: 'Driver ID is required'
        });
      }

      if (!departureTime) {
        return res.status(400).json({
          success: false,
          message: 'Departure time is required'
        });
      }

      // Check driver availability
      const availability = await DriverAvailabilityService.checkDriverAvailability(
        driverId,
        {
          departureTime: new Date(departureTime),
          distance: distance || 100,
          type: type || 'Standard'
        }
      );

      res.status(200).json({
        success: true,
        data: {
          available: availability.available,
          reasons: availability.reasons,
          autoAccept: availability.autoAccept,
          driver: availability.driver
        }
      });

    } catch (error) {
      console.error('Error checking driver availability:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to check driver availability',
        error: error.message
      });
    }
  }

  // Get all available drivers for a trip
  async getAvailableDrivers(req, res) {
    try {
      const { departureTime, distance, type } = req.query;

      const tripDetails = {
        departureTime: departureTime ? new Date(departureTime) : new Date(),
        distance: distance ? parseFloat(distance) : 100,
        type: type || 'Standard'
      };

      const availableDrivers = await DriverAvailabilityService.getAvailableDrivers(tripDetails);

      res.status(200).json({
        success: true,
        data: availableDrivers,
        summary: {
          total: availableDrivers.length,
          available: availableDrivers.filter(d => d.available).length,
          unavailable: availableDrivers.filter(d => !d.available).length
        }
      });

    } catch (error) {
      console.error('Error getting available drivers:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get available drivers',
        error: error.message
      });
    }
  }

  // Auto-assign driver to trip
  async autoAssignDriver(req, res) {
    try {
      const { tripId } = req.params;
      const Trip = require('../models/Trip');

      const trip = await Trip.findById(tripId).populate('routeId');
      if (!trip) {
        return res.status(404).json({
          success: false,
          message: 'Trip not found'
        });
      }

      const tripDetails = {
        id: trip._id,
        origin: trip.routeId?.origin,
        destination: trip.routeId?.destination,
        departureTime: trip.departureTime,
        distance: trip.routeId?.distance || 100,
        type: trip.type || 'Standard'
      };

      const assignment = await DriverAvailabilityService.autoAssignDriver(
        tripDetails,
        trip.driverId
      );

      if (!assignment.success) {
        return res.status(400).json({
          success: false,
          message: assignment.message,
          availableDrivers: assignment.drivers
        });
      }

      // Update trip with assigned driver
      trip.driverId = assignment.driver.id;
      await trip.save();

      // Update user's total trips count
      await User.findByIdAndUpdate(assignment.driver.id, {
        $inc: { totalTrips: 1 }
      });

      // Notify driver if auto-accept is enabled
      if (assignment.autoAccept) {
        await DriverAvailabilityService.notifyDriverAssignment(assignment.driver.id, tripDetails);
      }

      res.status(200).json({
        success: true,
        message: assignment.message,
        data: {
          trip: trip,
          assignedDriver: assignment.driver,
          autoAccepted: assignment.autoAccept
        }
      });

    } catch (error) {
      console.error('Error auto-assigning driver:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to auto-assign driver',
        error: error.message
      });
    }
  }
}

module.exports = new AdminDriverController();