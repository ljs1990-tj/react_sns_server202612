const express = require('express');
const router = express.Router();
require('dotenv').config();

let connection;
router.setConnection = (conn) => {
    connection = conn;
}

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