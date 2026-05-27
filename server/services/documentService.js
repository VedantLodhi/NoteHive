const mongoose = require("mongoose");
const Document = require("../models/documentModel");

const createDocument = async (docData) => {
   return await Document.create(docData);
};

const getDocumentsByUser = async (userId) => {
   return await Document.find({ userId })
      .sort({ createdAt: -1 });
};

const getDocumentById = async (documentId, userId) => {

   // Validate Mongo ObjectId
   if (!mongoose.Types.ObjectId.isValid(documentId)) {
      throw Object.assign(
         new Error("Invalid document ID"),
         { statusCode: 400 }
      );
   }

   const document = await Document.findOne({
      _id: documentId,
      userId
   });

   if (!document) {
      throw Object.assign(
         new Error("Document not found"),
         { statusCode: 404 }
      );
   }

   return document;
};

module.exports = {
   createDocument,
   getDocumentsByUser,
   getDocumentById,
};