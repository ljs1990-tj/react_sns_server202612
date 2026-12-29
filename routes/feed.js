const express = require('express');
const multer = require("multer");
const fs = require("fs");
const fsPromise = require("fs/promises");
const { randomUUID } = require("crypto");
const oracledb = require("oracledb");

const router = express.Router();
require('dotenv').config();

let connection;
router.setConnection = (conn) => {
    connection = conn;
}

// uploads 폴더가 없으면 생성
fs.mkdirSync("uploads/", { recursive: true });

// 파일 저장 경로 및 파일명 설정
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, "uploads/");
    },
    filename: (req, file, cb) => {
        // 한글 파일명이 깨지는 환경에서 사용
        const decodedName = Buffer.from(file.originalname, "latin1").toString("utf8");

        // 파일 이름이 중복되지 않도록 고유한 값 추가
        cb(null, Date.now() + "-" + randomUUID() + "-" + decodedName);
    }
});

const upload = multer({
    storage,
    limits: {
        files: 10,
        fileSize: 10 * 1024 * 1024
    }
});

// 피드 등록 및 파일 업로드
router.post("/", upload.array("file"), async (req, res) => {
    const { userId, title, content } = req.body;
    const files = req.files || [];  

    try {
        // 1. 피드 등록
        const result = await connection.execute(
            `INSERT INTO TBL_FEED(ID, USERID, TITLE, CONTENT)
             VALUES(FEED_SEQ.NEXTVAL, :userId, :title, :content)
             RETURNING ID INTO :feedId`,
            {
                userId, title, content,
                feedId: {
                    dir: oracledb.BIND_OUT,
                    type: oracledb.NUMBER
                }
            },
            { autoCommit: false }
        );

        // 2. 방금 등록한 피드의 PK 가져오기
        const feedId = result.outBinds.feedId[0];

        // 3. 업로드된 파일 정보를 하나씩 DB에 저장
        for (let file of files) {
            let filename = file.filename;
            let destination = file.destination;

            await connection.execute(
                `INSERT INTO TBL_FEED_IMG
                 VALUES(FEED_IMG_SEQ.NEXTVAL, :feedId, :filename, :destination)`,
                [feedId, filename, "/" + destination + filename],
                { autoCommit: false }
            );
        }

        // 4. 모든 INSERT가 성공하면 COMMIT
        await connection.commit();

        res.json({
            message: "추가되었습니다.",
            success: true,
            feedId: feedId
        });

    } catch (error) {
        console.error("error => ", error);

        // 5. 오류가 발생하면 DB 작업을 모두 취소
        if (connection) {
            await connection.rollback().catch(console.error);
        }

        // 6. 이미 업로드된 실제 파일들도 삭제
        for (let file of files) {
            await fsPromise.unlink(file.path).catch(console.error);
        }

        res.status(500).json({
            message: "에러가 발생했습니다.",
            success: false
        });

    } 
});

// comment start
router.get("/comment", async (req, res) => {
    const { feedId, userId } = req.query;
    try {
        let query = `
            SELECT 
                C.*, DECODE(L.COMMENTID, NULL, 0, 1) SELECTED
            FROM TBL_FEED_COMMENT C
            LEFT JOIN TBL_COMMENT_LIKE L ON C.COMMENTID = L.COMMENTID AND C.USERID = '${userId}'
            WHERE FEEDID = ${feedId}
            ORDER BY C.COMMENTID ASC
        `;
        let result = await connection.execute(query);
        const columnNames = result.metaData.map(column => column.name);
        // 쿼리 결과를 JSON 형태로 변환
        const rows = result.rows.map(row => {
        // 각 행의 데이터를 컬럼명에 맞게 매핑하여 JSON 객체로 변환
        const obj = {};
        columnNames.forEach((columnName, index) => {
            obj[columnName] = row[index];
            });
            return obj;
        });  

        res.json({
            success : true,
            commentList : rows
        })

    } catch (error) {
        console.error('에러 발생!', error);
        res.status(500).json({
            message : "서버 에러 발생!",
            success : false
        });
    }
})

router.post("/comment", async (req, res) => {
    const { feedId, userId, content } = req.body;
    // console.log(feedId, userId, comment);
    try {

        await connection.execute(
            `INSERT INTO TBL_FEED_COMMENT VALUES(FEED_COMMENT_SEQ.NEXTVAL, :feedId, :userId, :content, SYSDATE)`,
            [feedId, userId, content],
            { autoCommit : true }
        );
       
        res.json({
            message : "등록되었습니다.",
            success : true
        });
    } catch (error) {
        console.error('에러 발생!', error);
        res.status(500).json({
            message : "서버 에러 발생!",
            success : false
        });
    }
});

router.post("/comment/like", async (req, res) => {
    const { commentId, userId, kind } = req.body;
    try {
        let query = "";
        if(kind == "I"){
            query = `
                INSERT INTO TBL_COMMENT_LIKE VALUES(${commentId}, '${userId}', SYSDATE)
            `;
        } else {
            query = `
                DELETE FROM TBL_COMMENT_LIKE WHERE COMMENTID = ${commentId} AND USERID = '${userId}'
            `;
        }
        

        await connection.execute(
            query,
            [],
            { autoCommit : true }
        );
       
        res.json({
            message : "성공",
            success : true
        });
    } catch (error) {
        console.error('에러 발생!', error);
        res.status(500).json({
            message : "서버 에러 발생!",
            success : false
        });
    }
});

// comment end


router.get("/:userId", async (req, res) => {
    const { userId } = req.params;
    const query = `
        SELECT * 
        FROM TBL_FEED F
        INNER JOIN TBL_FEED_IMG I ON F.ID = I.FEEDID
        WHERE USERID = '${userId}'
    `;
    try {
        let result = await connection.execute(query);
        const columnNames = result.metaData.map(column => column.name);
        // 쿼리 결과를 JSON 형태로 변환
        const rows = result.rows.map(row => {
        // 각 행의 데이터를 컬럼명에 맞게 매핑하여 JSON 객체로 변환
        const obj = {};
        columnNames.forEach((columnName, index) => {
            obj[columnName] = row[index];
            });
            return obj;
        });  

        res.json({
            list : rows,
            message : "조회 성공!",
            success : true
        });

        
    } catch (error) {
        console.error("에러 발생! ", error);
        res.status(500).json({
            message : "서버 에러!",
            success : false
        });
    }
})

module.exports = router;