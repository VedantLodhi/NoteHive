const Activity = require("../models/activityModel");

/**
 * Utility to log user activities in the database.
 * Does not throw errors to ensure primary user request flows are not disrupted on logger failure.
 */
const logActivity = async (userId, type, title, description, metadata = {}) => {
  try {
    if (!userId) return null;
    const activity = new Activity({
      userId,
      type,
      title,
      description,
      metadata,
    });
    await activity.save();
    return activity;
  } catch (error) {
    console.error("Failed to log activity:", error);
    return null;
  }
};

module.exports = { logActivity };
