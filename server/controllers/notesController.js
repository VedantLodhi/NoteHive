const Note = require("../models/notesModel");
const { ObjectId } = require("mongodb");
const DOMPurify = require("isomorphic-dompurify");

// ✅ Create Note (Any authenticated user can create notes)
const createNote = async (req, res) => {
  try {
    const { title, subject, content, fileUrl, originalFileName, isUploadedFile } = req.body;
    if (!title || !subject || !content) {
      return res.status(400).json({ message: "All fields are required." });
    }

    const sanitizedContent = DOMPurify.sanitize(content);

    const newNote = new Note({
      title,
      subject,
      content: sanitizedContent,
      fileUrl,
      originalFileName,
      isUploadedFile,
      createdBy: req.user._id, // Associate note with the logged-in user
      createdAt: new Date(),
    });

    await newNote.save();
    const { logActivity } = require("../utils/activityLogger");
    await logActivity(
      req.user._id,
      "note_created",
      "Note Created",
      `Created concept note "${newNote.title}".`,
      { noteId: newNote._id }
    );
    res.status(201).json({ message: "Note created successfully!", note: newNote });
  } catch (error) {
    console.error("Error creating note:", error);
    res.status(500).json({ message: "Internal Server Error", error: error.message });
  }
};

// ✅ Get Notes by Subject (Any authenticated user)
const getNotesBySubject = async (req, res) => {
  try {
    let query = { subject: req.params.subject };
    if (req.user.role !== "admin") {
      query.createdBy = req.user._id;
    }
    const notes = await Note.find(query).sort({ createdAt: -1 });
    res.json(notes);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ✅ Edit Note (Users can edit their own notes, admins can edit any note)
const editNote = async (req, res) => {
  try {
    const note = await Note.findById(req.params.id);
    
    // Check if note exists
    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }
    
    // Check if user owns the note OR is admin
    // Note: Using createdBy instead of userId based on your model
    if (note.createdBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: "Not authorized to edit this note" });
    }
    
    // Update the note
    note.title = req.body.title || note.title;
    note.subject = req.body.subject || note.subject;
    note.content = DOMPurify.sanitize(req.body.content || note.content);

    await note.save();
    const { logActivity } = require("../utils/activityLogger");
    await logActivity(
      req.user._id,
      "note_updated",
      "Note Updated",
      `Updated concept note "${note.title}".`,
      { noteId: note._id }
    );
    res.json({ message: "Note updated successfully", note });
  } catch (error) {
    console.error("Error editing note:", error);
    res.status(500).json({ message: error.message });
  }
};

// ✅ Delete Note (Users can delete their own notes, admins can delete any note)
const deleteNote = async (req, res) => {
  try {
    const note = await Note.findById(req.params.id);
    
    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }

    // Check if user owns the note OR is admin
    if (note.createdBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: "Not authorized to delete this note" });
    }

    const noteTitle = note.title;
    await note.deleteOne();
    const { logActivity } = require("../utils/activityLogger");
    await logActivity(
      req.user._id,
      "note_deleted",
      "Note Deleted",
      `Deleted concept note "${noteTitle}".`,
      { noteId: req.params.id }
    );
    res.json({ message: "Note deleted successfully" });
  } catch (error) {
    console.error("Error deleting note:", error);
    res.status(500).json({ message: error.message });
  }
};

const getNotes = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    let query = {};
    if (req.user.role !== "admin") {
      query.createdBy = req.user._id;
    }

    const notes = await Note.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit);
    res.json(notes);
  } catch (error) {
    console.error("Error fetching notes:", error);
    res.status(500).json({ error: "Failed to fetch notes" });
  }
};

// ✅ Get Single Note by ID (Any authenticated user can view notes)
const getNoteById = async (req, res) => {
  try {
    const note = await Note.findById(req.params.id);

    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }

    if (note.createdBy.toString() !== req.user._id.toString() && req.user.role !== "admin") {
      return res.status(403).json({ message: "Not authorized to view this note" });
    }

    res.status(200).json({ note });
  } catch (error) {
    console.error("Error in getNoteById:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  createNote,
  getNotesBySubject,
  editNote,
  deleteNote,
  getNotes,
  getNoteById
};